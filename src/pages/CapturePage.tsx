/**
 * CapturePage（/capture）——手机端轻页面（PHOTO-CAPTURE-SPEC §3.2）。
 * 无需 Vault 登录，仅作桌面已解锁会话的「远程摄像头」：
 * 读 ?session= → getUserMedia(后置) → 实时预览 → 拍照 → 经 PeerJS DataConnection 发回桌面。
 *
 * 本页渲染在 LockGate / AppShell 之外（src/App.tsx 顶层独立 Route），手机无 Vault。
 */
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Peer from 'peerjs';
import { Button, Icon, Notice } from '../components/ui';

export default function CapturePage() {
  const [params] = useSearchParams();
  const session = params.get('session') ?? '';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settledRef = useRef(false);

  const [camReady, setCamReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!session) {
      setError('缺少会话参数（session）');
      return;
    }
    let stream: MediaStream | null = null;
    async function init(): Promise<void> {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCamReady(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : '无法访问摄像头，请检查权限');
      }
    }
    void init();
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
      peerRef.current?.destroy();
      peerRef.current = null;
      if (timeoutRef.current != null) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [session]);

  function clearConnectTimeout(): void {
    if (timeoutRef.current != null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }

  async function handleCapture(): Promise<void> {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !session) {
      setError('相机未就绪');
      return;
    }
    if (video.videoWidth === 0) {
      setError('画面尚未就绪，请稍候');
      return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('无法读取画面');
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          setError('拍照失败，请重试');
          return;
        }
        try {
          setSending(true);
          setError(null);
          settledRef.current = false;
          const peer = new Peer();
          peerRef.current = peer;

          peer.on('error', (e) => {
            settledRef.current = true;
            setError(e?.message ?? '连接失败');
            setSending(false);
            clearConnectTimeout();
          });

          const conn = peer.connect(session, { reliable: true });

          conn.on('open', () => {
            settledRef.current = true;
            clearConnectTimeout();
            try {
              conn.send(blob);
              setSent(true);
              setSending(false);
              // 发送完成后稍候销毁，确保对端收妥
              window.setTimeout(() => peer.destroy(), 1500);
            } catch {
              setError('照片发送失败，请重试');
              setSending(false);
            }
          });

          conn.on('error', () => {
            settledRef.current = true;
            setError('发送失败，请重试');
            setSending(false);
            clearConnectTimeout();
          });

          // ~20s 超时兜底：跨网无 TURN 时连接会静默挂起，卡在「发送中…」永不结束
          timeoutRef.current = setTimeout(() => {
            if (settledRef.current) return;
            settledRef.current = true;
            setError('连接超时，请改用本机上传或重试');
            setSending(false);
            try {
              peer.destroy();
            } catch {
              /* 已销毁则忽略 */
            }
            peerRef.current = null;
          }, 20000);
        } catch (e) {
          setError(e instanceof Error ? e.message : '发送失败');
          setSending(false);
        }
      },
      'image/jpeg',
      0.9,
    );
  }

  function handleRetake(): void {
    setSent(false);
    setError(null);
    clearConnectTimeout();
  }

  return (
    <div className="flex min-h-[100dvh] flex-col bg-bg text-fg">
      <header className="flex items-center gap-space-3 border-b border-border px-space-4 py-space-3">
        <Icon name="smartphone" size={20} className="text-accent" />
        <div>
          <h1 className="text-lg font-semibold">手机拍照录入</h1>
          <p className="text-xs text-muted">照片仅在设备间点对点传回桌面</p>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-space-4 p-space-4">
        {!session ? (
          <Notice tone="danger" icon="alertTriangle">
            缺少会话参数，请重新从桌面扫码进入。
          </Notice>
        ) : null}

        {error ? (
          <>
            <Notice tone="danger" icon="alertTriangle">
              {error}
            </Notice>
            <Notice tone="info" icon="smartphone">
              跨网连接不稳定时，可在桌面端「今日概览」点「拍照上传」→「本机上传」直接拍照或选图，无需手机扫码回传。
            </Notice>
          </>
        ) : null}

        {sent ? (
          <Notice tone="success" icon="checkCircle">
            已发送，可在桌面确认识别结果并写入档案。
          </Notice>
        ) : null}

        <div className="relative flex-1 overflow-hidden rounded-md border border-border bg-black/80">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover"
            aria-label="摄像头预览"
          />
          {!camReady && !error ? (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-muted">
              正在启动摄像头…
            </div>
          ) : null}
        </div>

        {/* 离屏 canvas，仅用于截图 */}
        <canvas ref={canvasRef} className="hidden" />

        {sent ? (
          <Button variant="secondary" block onClick={handleRetake} disabled={sending}>
            <Icon name="refresh" size={18} />
            再拍一张
          </Button>
        ) : (
          <Button variant="primary" block onClick={() => void handleCapture()} disabled={!camReady || sending}>
            <Icon name="camera" size={18} />
            {sending ? '发送中…' : '拍照并发送'}
          </Button>
        )}
      </main>
    </div>
  );
}
