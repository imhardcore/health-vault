/**
 * Netlify Function: /api/analyze（拍照识别后端 — 腾讯云 OCR 版，方式 B）。
 *
 * 入参 JSON: { image: string /* dataURL *\/, hint?: "medication"|"metric"|"record" }
 * 出参 JSON: { entity, confidence, fields, raw? }
 *
 * 识别后端：腾讯云「文档抽取（多模态版）」ExtractDocMulti（别名 SmartStructuralPro），
 * 医疗场景专门优化，支持印刷体图片与 PDF，输出 StructuralList(key-value) + WordList(全文)。
 * 本函数把 OCR 结构化结果映射成 capture-mapping.ts 认识的
 * { entity:'record', fields:{ subKind, drugName/spec/quantity/usage/testName/result/unit/
 *   refRange/labName/title/hospital/dept/doctor/diagnosis/note/occurredAt... } }。
 *
 * 现阶段范围（杨总 2026-08-14 拍板）：仅识别「病例 / 处方 / 检查报告」三类，
 * 均为纸质打印成品或 PDF 图片 → 全部落到 record 子类型，故真实路径统一输出 entity:'record'。
 *
 * 密钥仅读 process.env.TENCENT_SECRET_ID / TENCENT_SECRET_KEY（来自 SecretKey.csv），
 * 绝不硬编码、绝不进仓库。
 * 兜底：无密钥或 USE_MOCK==='1' 时返回确定性 mock，便于无密钥冒烟。
 */
import { createHmac, createHash } from 'node:crypto';

interface AnalyzeRequest {
  image?: string;
  hint?: 'medication' | 'metric' | 'record';
}

interface AnalyzeResponse {
  entity: 'medication' | 'metric' | 'record';
  confidence: number;
  fields: Record<string, unknown>;
  raw?: string;
}

/* ---------------- 腾讯云 TC3-HMAC-SHA256 签名 ---------------- */
const OCR_HOST = 'ocr.tencentcloudapi.com';
const OCR_ACTION = 'ExtractDocMulti';
const OCR_VERSION = '2018-11-19';
const OCR_SERVICE = 'ocr';

function sha256Hex(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex');
}
function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

function tc3Signature(
  secretId: string,
  secretKey: string,
  payload: string,
  timestamp: number,
): string {
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const contentType = 'application/json; charset=utf-8';
  const hashedPayload = sha256Hex(payload);
  const credentialScope = `${date}/${OCR_SERVICE}/tc3_request`;
  const canonicalHeaders = `content-type:${contentType}\nhost:${OCR_HOST}\n`;
  const signedHeaders = 'content-type;host';
  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    signedHeaders,
    hashedPayload,
  ].join('\n');
  const stringToSign = [
    'TC3-HMAC-SHA256',
    String(timestamp),
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');
  const secretDate = hmac(`TC3${secretKey}`, date);
  const secretService = hmac(secretDate, OCR_SERVICE);
  const secretSigning = hmac(secretService, 'tc3_request');
  const signature = createHmac('sha256', secretSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');
  return `TC3-HMAC-SHA256 Credential=${secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
}

/* ---------------- 响应解析 + 映射 ---------------- */
interface TencentOCRResponse {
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

function parseOCR(raw: TencentOCRResponse): { kv: Record<string, string>; fullText: string } {
  const resp = raw.Response ?? {};
  const kv: Record<string, string> = {};
  const lines: string[] = [];
  for (const group of resp.StructuralList ?? []) {
    for (const g of group.Groups ?? []) {
      for (const ln of g.Lines ?? []) {
        const k = ln.Key?.AutoName?.trim();
        const v = ln.Value?.AutoContent?.trim();
        if (k && v) {
          kv[k] = v;
          lines.push(`${k}：${v}`);
        }
      }
    }
  }
  for (const w of resp.WordList ?? []) {
    if (w.DetectedText) lines.push(w.DetectedText.trim());
  }
  return { kv, fullText: lines.join('\n') };
}

// 中文 OCR 字段名 → 我们 schema 键（capture-mapping.ts 识别）
const KEY_ALIASES: Record<string, string[]> = {
  drugName: ['药品名称', '药名', '品名', '药物名称', '药物'],
  spec: ['规格', '剂型'],
  quantity: ['数量', '盒数', '发药数量'],
  usage: ['用法用量', '用法', '服用方法', '给药频次', '频次'],
  testName: ['检验项目', '项目名称', '检查项目', '项目'],
  result: ['结果', '结果值', '测定值', '检测值', '检验值', '数值', '结论'],
  unit: ['单位', '计量单位'],
  refRange: ['参考范围', '参考值', '参考区间', '正常范围'],
  labName: ['报告单位', '检验机构', '检测机构', '化验室', '实验室'],
  title: ['主诉', '标题', '病历摘要', '就诊原因'],
  hospital: ['医院', '医疗机构', '就诊医院', '检查医院', '送检医院', '机构名称'],
  dept: ['科室', '就诊科室', '检查科室'],
  doctor: ['医生', '医师', '主治医师', '接诊医生', '送检医生', '医师签名'],
  diagnosis: ['诊断', '初步诊断', '印象', '临床诊断', '诊断意见', '出院诊断'],
  note: ['备注', '建议', '意见', '医嘱', '注意事项'],
  occurredAt: ['日期', '就诊日期', '检查日期', '报告日期', '采样日期', '送检日期', '时间'],
};

type SubKind = 'prescription' | 'lab' | 'imaging' | 'inpatient' | 'outpatient';

function detectSubKind(text: string): SubKind {
  if (/处方|处方笺|rx/i.test(text)) return 'prescription';
  if (/影像|ct|mri|磁共振|超声|放射|dr|cr|x线|造影/i.test(text)) return 'imaging';
  if (/出院|住院/i.test(text)) return 'inpatient';
  if (/检验|化验|报告单|检测报告|检验报告/i.test(text)) return 'lab';
  if (/门诊|诊断|病历|初诊|复诊/i.test(text)) return 'outpatient';
  return 'outpatient';
}

function mapFields(kv: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(kv)) {
    // 最长别名优先：避免「报告单位」被「单位」(unit) 抢匹配，应归 labName
    let bestKey: string | null = null;
    let bestLen = 0;
    for (const [schemaKey, aliases] of Object.entries(KEY_ALIASES)) {
      for (const alias of aliases) {
        if (k.includes(alias) && alias.length > bestLen) {
          bestKey = schemaKey;
          bestLen = alias.length;
        }
      }
    }
    if (bestKey) out[bestKey] = v;
  }
  return out;
}

/* ---------------- mock 兜底 ---------------- */
function mockResult(hint?: string): AnalyzeResponse {
  if (hint === 'metric') {
    return {
      entity: 'metric',
      confidence: 0.9,
      fields: {
        name: 'blood_pressure',
        kind: 'bp',
        value: 128,
        systolic: 128,
        diastolic: 82,
        unit: 'mmHg',
        date: new Date().toISOString(),
        refRange: '<140/90',
      },
    };
  }
  if (hint === 'medication') {
    return {
      entity: 'medication',
      confidence: 0.9,
      fields: {
        name: '示例药',
        dose: '500mg',
        frequency: 'bid',
        startDate: new Date().toISOString(),
        route: 'oral',
        notes: '饭后服用',
      },
    };
  }
  return {
    entity: 'record',
    confidence: 0.9,
    fields: {
      subKind: 'outpatient',
      category: 'outpatient',
      title: '门诊就诊',
      date: new Date().toISOString(),
      hospital: '示例医院',
      doctor: '张医生',
      summary: '上呼吸道感染',
    },
  };
}

/* ---------------- 工具 ---------------- */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function dataUrlToBase64(image: string): string {
  const idx = image.indexOf(',');
  return idx >= 0 ? image.slice(idx + 1) : image;
}

/* ---------------- 主入口 ---------------- */
export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: '仅支持 POST' }, 405);
  }
  let payload: AnalyzeRequest;
  try {
    payload = (await request.json()) as AnalyzeRequest;
  } catch {
    return jsonResponse({ error: '请求体不是合法 JSON' }, 400);
  }
  const image = payload.image;
  if (typeof image !== 'string' || image.length === 0) {
    return jsonResponse({ error: '缺少 image（dataURL）' }, 400);
  }

  // 兜底：无密钥或显式 mock
  if (!process.env.TENCENT_SECRET_ID || process.env.USE_MOCK === '1') {
    return jsonResponse(mockResult(payload.hint));
  }

  const secretId = process.env.TENCENT_SECRET_ID;
  const secretKey = process.env.TENCENT_SECRET_KEY ?? '';
  const timestamp = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({ ImageBase64: dataUrlToBase64(image) });
  const authorization = tc3Signature(secretId, secretKey, body, timestamp);

  try {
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
      return jsonResponse({ error: `OCR 识别失败：${msg}` }, 502);
    }
    const { kv, fullText } = parseOCR(data);
    const subKind = detectSubKind(
      fullText + '\n' + Object.entries(kv).map(([k, v]) => `${k} ${v}`).join('\n'),
    );
    const fields = mapFields(kv);
    fields.subKind = subKind;
    fields.category = subKind;
    return jsonResponse({ entity: 'record', confidence: 0.88, fields, raw: fullText });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'OCR 识别失败' }, 502);
  }
}
