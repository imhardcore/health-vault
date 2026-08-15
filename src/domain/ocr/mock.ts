/**
 * mock 兜底（与部署无关）。
 * 无密钥或显式 USE_MOCK 时返回确定性结果，便于无密钥冒烟。
 */
import type { AnalyzeResponse } from './types';

export function mockResult(hint?: string): AnalyzeResponse {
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
