/**
 * OCR 业务核心统一入口（与部署无关）。
 *
 * 两种部署（Netlify Function / 本机 Hono）各写一层薄入口 import 本文件，
 * 业务核心（签名、解析、映射、mock、真实调用）全部收敛在此，互不打扰。
 *
 * 行为与原 netlify/functions/analyze.ts handler 100% 等价：
 *  - 兜底：无 secretId 或 useMock=true → 走 mockResult(hint)
 *  - 真实路径：返回 { entity:'record', confidence:0.88, fields:{...subKind,category}, raw }
 */
import type { AnalyzeResponse } from './types';
import { mockResult } from './mock';
import { dataUrlToBase64, callTencentOCR } from './tencentOcr';
import { detectSubKind, mapFields } from './mapFields';

export interface BackendEnv {
  secretId?: string;
  secretKey?: string;
  useMock?: boolean;
}

export type AnalyzeHint = 'medication' | 'metric' | 'record';

export async function analyzeImageBackend(
  image: string,
  env: BackendEnv,
  hint?: AnalyzeHint,
): Promise<AnalyzeResponse> {
  // 兜底：无密钥或显式 mock —— 等价原 handler 的 if (!TENCENT_SECRET_ID || USE_MOCK==='1')
  if (!env.secretId || env.useMock) {
    return mockResult(hint);
  }

  try {
    const { kv, fullText } = await callTencentOCR(
      dataUrlToBase64(image),
      env.secretId,
      env.secretKey ?? '',
    );
    const subKind = detectSubKind(
      fullText + '\n' + Object.entries(kv).map(([k, v]) => `${k} ${v}`).join('\n'),
    );
    const fields = mapFields(kv);
    fields.subKind = subKind;
    fields.category = subKind;
    return { entity: 'record', confidence: 0.88, fields, raw: fullText };
  } catch (err) {
    throw err instanceof Error ? err : new Error('OCR 识别失败');
  }
}

export type { AnalyzeResponse, AnalyzeRequest, SubKind, TencentOCRResponse } from './types';
export { mockResult } from './mock';
export { dataUrlToBase64, callTencentOCR } from './tencentOcr';
export { parseOCR, KEY_ALIASES, detectSubKind, mapFields } from './mapFields';
export { tc3Signature, OCR_HOST, OCR_ACTION, OCR_VERSION, OCR_SERVICE, sha256Hex, hmac } from './sign';
