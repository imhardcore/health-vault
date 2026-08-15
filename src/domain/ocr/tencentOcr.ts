/**
 * 真实调用腾讯云 OCR（与部署无关）。
 * 仅依赖 fetch（Node 18+ 内置）与 node:crypto 签名，两种部署入口共用。
 */
import type { TencentOCRResponse } from './types';
import { parseOCR } from './mapFields';
import { tc3Signature, OCR_HOST, OCR_ACTION, OCR_VERSION } from './sign';

/** 从 dataURL 中提取 base64 主体。 */
export function dataUrlToBase64(image: string): string {
  const idx = image.indexOf(',');
  return idx >= 0 ? image.slice(idx + 1) : image;
}

/**
 * 调用腾讯云「文档抽取（多模态版）」ExtractDocMulti。
 * @param imageBase64 图片 base64（不含 dataURL 前缀）
 * @returns 解析后的 { kv, fullText }
 * @throws 当 HTTP 状态非 2xx 或腾讯云返回 Error 时抛出 Error（携带可读信息）
 */
export async function callTencentOCR(
  imageBase64: string,
  secretId: string,
  secretKey: string,
): Promise<{ kv: Record<string, string>; fullText: string }> {
  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({ ImageBase64: imageBase64 });
  const authorization = tc3Signature(secretId, secretKey, body, timestamp);
  const resp = await fetch(`https://${OCR_HOST}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Host: OCR_HOST,
      'X-TC-Action': OCR_ACTION,
      'X-TC-Version': OCR_VERSION,
      'X-TC-Timestamp': String(timestamp),
      Authorization: authorization,
    },
    body,
  });
  const data = (await resp.json()) as TencentOCRResponse;
  if (!resp.ok || data.Response?.Error) {
    const msg = data.Response?.Error?.Message ?? `腾讯云 OCR 返回 ${resp.status}`;
    throw new Error(msg);
  }
  return parseOCR(data);
}
