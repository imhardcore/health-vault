/**
 * /api/analyze 客户端封装（PHOTO-CAPTURE-SPEC §3.3）。
 * 把拍照所得 dataURL 发给 Netlify Function，返回结构化识别结果。
 * 不在此处硬编码密钥——密钥仅存在于服务端环境变量。
 */
import type { AnalyzeResult } from '../domain/capture-mapping';

export type AnalyzeHint = 'medication' | 'metric' | 'record';

export async function analyzeImage(
  dataUrl: string,
  hint?: AnalyzeHint,
): Promise<AnalyzeResult> {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: dataUrl, hint }),
  });
  if (!res.ok) {
    throw new Error(`识别服务返回 ${res.status}`);
  }
  const data = (await res.json()) as AnalyzeResult;
  if (!data || typeof data.entity !== 'string') {
    throw new Error('识别结果格式异常');
  }
  return data;
}
