/**
 * CaptureSession（PHOTO-CAPTURE-SPEC §3.1）。
 *
 * 桌面端：生成一次性 session（兼作 PeerJS peer id）→ 渲染二维码 → 通过 WebRTC
 * DataConnection 接收手机发回的照片 → 原图加密落 OPFS（addAttachment）+ 调
 * /api/analyze 识别 → 暴露 result 供 ExtractResultCard 确认写库。
 *
 * 状态机：idle → waiting → receiving → done | error。
 * TTL：5 分钟未连接或一次成功后销毁 peer，防止二维码复用。
 */
import { create } from 'zustand';
import Peer from 'peerjs';
import QRCode from 'qrcode';
import { addAttachment } from '../domain/repositories/attachments';
import { analyzeImage } from '../lib/analyze';
import type { AnalyzeResult } from '../domain/capture-mapping';

export type CaptureStatus = 'idle' | 'waiting' | 'receiving' | 'done' | 'error';

/** 扫码落地域名（与部署一致；仅作二维码文本，不含任何密钥）。 */
const CAPTURE_URL_BASE = 'https://yy-health.netlify.app/capture';
const TTL_MS = 5 * 60 * 1000;

// 非响应式持有 peer / 定时器，避免无谓重渲染
let peer: Peer | null = null;
let ttlTimer: ReturnType<typeof setTimeout> | null = null;

function clearPeer(): void {
  if (ttlTimer) {
    clearTimeout(ttlTimer);
    ttlTimer = null;
  }
  if (peer) {
    try {
      peer.destroy();
    } catch {
      /* 已销毁则忽略 */
    }
    peer = null;
  }
}

async function toBytes(data: unknown): Promise<Uint8Array> {
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return new Uint8Array(await data.arrayBuffer());
  }
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data instanceof Uint8Array) return data;
  throw new Error('收到无法识别的传输格式');
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('读取图片失败'));
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBytes(dataUrl: string): Promise<{ bytes: Uint8Array; mime: string }> {
  const comma = dataUrl.indexOf(',');
  const header = comma >= 0 ? dataUrl.slice(0, comma) : '';
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
  const mime = /data:([^;]+)/.exec(header)?.[1] ?? 'image/jpeg';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, mime };
}

interface CaptureState {
  status: CaptureStatus;
  qrDataUrl: string | null;
  result: AnalyzeResult | null;
  error: string | null;
  /** 原图落库后的附件 id，供 record 类写库回填 attachmentIds */
  attachmentId: string | null;
  /** 发起一次新的捕获会话；recordId 可为 null（仅关联成员） */
  start: (recordId: string | null, memberId: string) => Promise<void>;
  /** 主动取消（关闭弹窗 / 用户点取消） */
  stop: () => void;
  /** 确认或放弃结果后，复位全部状态 */
  consume: () => void;
  /** 本机直传：直接识别 dataURL 并写入 result（不跨网、不落 OPFS 附件）。失败置 error。 */
  analyzeDirect: (dataUrl: string, memberId: string) => Promise<void>;
}

export const useCaptureStore = create<CaptureState>((set, get) => ({
  status: 'idle',
  qrDataUrl: null,
  result: null,
  error: null,
  attachmentId: null,

  async start(recordId, memberId) {
    clearPeer();
    const session = crypto.randomUUID();
    set({ status: 'waiting', qrDataUrl: null, result: null, error: null, attachmentId: null });

    // 生成二维码（失败不阻断，仍可手动抄 session 文本）
    try {
      const url = `${CAPTURE_URL_BASE}?session=${session}`;
      const qr = await QRCode.toDataURL(url, { width: 248, margin: 2 });
      set({ qrDataUrl: qr });
    } catch {
      /* 忽略二维码生成失败 */
    }

    const p = new Peer(session);
    peer = p;

    p.on('connection', (conn) => {
      conn.on('data', async (data: unknown) => {
        // 只处理首张照片，避免重复接收
        if (get().status === 'receiving' || get().status === 'done') return;
        try {
          set({ status: 'receiving' });
          if (ttlTimer) {
            clearTimeout(ttlTimer);
            ttlTimer = null;
          }

          const bytes = await toBytes(data);
          const mime = (data as Blob)?.type || 'image/jpeg';
          const filename = `capture-${Date.now()}.jpg`;

          // ① 原始凭证：原图加密落 OPFS
          const attachment = await addAttachment({
            memberId,
            recordId,
            filename,
            mime,
            plaintext: bytes,
          });

          // ② 还原 blob → dataURL → 调识别
          const blob = new Blob([bytes as unknown as BlobPart], { type: mime || 'image/jpeg' });
          const dataUrl = await blobToDataUrl(blob);
          const result = await analyzeImage(dataUrl);

          set({ status: 'done', result, attachmentId: attachment.id });
        } catch (err) {
          set({
            status: 'error',
            error: err instanceof Error ? err.message : '照片处理失败',
          });
        } finally {
          // 一次成功/失败即销毁 peer，二维码失效
          clearPeer();
        }
      });

      conn.on('error', () => {
        if (get().status !== 'done') {
          set({ status: 'error', error: '手机连接中断' });
        }
      });
    });

    p.on('error', (err) => {
      set({ status: 'error', error: err?.message ?? '连接初始化失败' });
    });

    ttlTimer = setTimeout(() => {
      if (get().status === 'waiting') {
        set({ status: 'error', error: '二维码已过期，请重新发起' });
        clearPeer();
      }
    }, TTL_MS);
  },

  stop() {
    clearPeer();
    if (get().status === 'waiting' || get().status === 'receiving') {
      set({ status: 'idle' });
    }
  },

  async analyzeDirect(dataUrl: string, memberId: string) {
    try {
      const result = await analyzeImage(dataUrl);
      // 本机直传：识别成功后才把原图加密落 OPFS 留存，避免失败产生孤儿附件。
      // ExtractResultCard 确认写库时会自动把 attachmentId 回挂到新建记录。
      const { bytes, mime } = await dataUrlToBytes(dataUrl);
      const filename = `capture-${Date.now()}.jpg`;
      const attachment = await addAttachment({
        memberId,
        recordId: null,
        filename,
        mime,
        plaintext: bytes,
      });
      set({ status: 'done', result, attachmentId: attachment.id });
    } catch (err) {
      set({ status: 'error', error: err instanceof Error ? err.message : '识别失败' });
    }
  },

  consume() {
    clearPeer();
    set({ status: 'idle', qrDataUrl: null, result: null, error: null, attachmentId: null });
  },
}));
