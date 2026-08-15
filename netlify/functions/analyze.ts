/**
 * Netlify Function: /api/analyze（薄入口）。
 *
 * 业务核心已抽到 src/domain/ocr（与部署无关），本文件只负责：
 *  - 解析请求 / 方法校验 / 入参校验
 *  - 从 Netlify 平台环境变量取密钥
 *  - 调 analyzeImageBackend，按原错误码（400/405/502）返回
 *
 * 行为与原实现 100% 等价（mock 兜底条件、错误码、结构一致）。
 */
import { analyzeImageBackend } from '../../src/domain/ocr';
import type { AnalyzeResponse } from '../../src/domain/ocr/types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: '仅支持 POST' }, 405);
  }
  let payload: { image?: string; hint?: 'medication' | 'metric' | 'record' };
  try {
    payload = (await request.json()) as { image?: string; hint?: 'medication' | 'metric' | 'record' };
  } catch {
    return jsonResponse({ error: '请求体不是合法 JSON' }, 400);
  }
  const image = payload.image;
  if (typeof image !== 'string' || image.length === 0) {
    return jsonResponse({ error: '缺少 image（dataURL）' }, 400);
  }
  try {
    const result: AnalyzeResponse = await analyzeImageBackend(
      image,
      {
        secretId: process.env.TENCENT_SECRET_ID,
        secretKey: process.env.TENCENT_SECRET_KEY,
        useMock: process.env.USE_MOCK === '1',
      },
      payload.hint,
    );
    return jsonResponse(result);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? `OCR 识别失败：${err.message}` : 'OCR 识别失败' },
      502,
    );
  }
}
