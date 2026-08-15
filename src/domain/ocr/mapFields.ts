/**
 * 腾讯云 OCR 响应解析 + 字段映射（与部署无关）。
 * 把 OCR 结构化结果映射成 capture-mapping.ts 认识的字段集合。
 */
import type { TencentOCRResponse, SubKind } from './types';

/** 解析腾讯云返回：抽取 key-value 与全文。 */
export function parseOCR(raw: TencentOCRResponse): { kv: Record<string, string>; fullText: string } {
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
export const KEY_ALIASES: Record<string, string[]> = {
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

export function detectSubKind(text: string): SubKind {
  if (/处方|处方笺|rx/i.test(text)) return 'prescription';
  if (/影像|ct|mri|磁共振|超声|放射|dr|cr|x线|造影/i.test(text)) return 'imaging';
  if (/出院|住院/i.test(text)) return 'inpatient';
  if (/检验|化验|报告单|检测报告|检验报告/i.test(text)) return 'lab';
  if (/门诊|诊断|病历|初诊|复诊/i.test(text)) return 'outpatient';
  return 'outpatient';
}

export function mapFields(kv: Record<string, string>): Record<string, unknown> {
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
