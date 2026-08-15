/**
 * OCR 识别核心类型（与部署无关）。
 * 这些类型同时被 Netlify Function 入口与本地 Hono 服务入口复用，
 * 不依赖任何部署平台 API。
 */

export interface AnalyzeRequest {
  image?: string;
  hint?: 'medication' | 'metric' | 'record';
}

export interface AnalyzeResponse {
  entity: 'medication' | 'metric' | 'record';
  confidence: number;
  fields: Record<string, unknown>;
  raw?: string;
}

/**
 * 病例/处方/检查报告子类型。
 * 现阶段三类纸质成品统一落到 record 实体，靠 subKind 区分。
 */
export type SubKind = 'prescription' | 'lab' | 'imaging' | 'inpatient' | 'outpatient';

/** 腾讯云「文档抽取（多模态版）」ExtractDocMulti 的响应结构（仅取我们需要的字段）。 */
export interface TencentOCRResponse {
  Response?: {
    StructuralList?: Array<{
      Groups?: Array<{
        Lines?: Array<{
          Key?: { AutoName?: string };
          Value?: { AutoContent?: string };
        }>;
      }>;
    }>;
    WordList?: Array<{ DetectedText?: string }>;
    Error?: { Code?: string; Message?: string };
  };
}
