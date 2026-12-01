import { uid } from './conditions';
import type { Sample, SampleValue } from './types';

export interface FieldMeta {
  name: string;
  label: string;
  kind: 'number' | 'string' | 'boolean';
}

/** 样例数据涉及的字段（条件编辑器下拉选项） */
export const FIELDS: FieldMeta[] = [
  { name: 'amount', label: '报销金额', kind: 'number' },
  { name: 'days', label: '请假天数', kind: 'number' },
  { name: 'department', label: '部门', kind: 'string' },
  { name: 'level', label: '员工级别', kind: 'string' },
  { name: 'region', label: '地区', kind: 'string' },
  { name: 'isForeign', label: '是否涉外', kind: 'boolean' }
];

export const DEFAULT_SAMPLES: Sample[] = [
  {
    id: uid('s'),
    name: '小额境内报销',
    data: { amount: 500, days: 1, department: '研发部', level: 'P5', region: '华东', isForeign: false }
  },
  {
    id: uid('s'),
    name: '中额境内报销',
    data: { amount: 3000, days: 2, department: '市场部', level: 'P6', region: '华北', isForeign: false }
  },
  {
    id: uid('s'),
    name: '大额境内报销',
    data: { amount: 12000, days: 3, department: '研发部', level: 'P7', region: '华南', isForeign: false }
  },
  {
    id: uid('s'),
    name: '大额涉外报销',
    data: { amount: 20000, days: 5, department: '市场部', level: 'P7', region: '海外', isForeign: true }
  },
  {
    id: uid('s'),
    name: '高管普通报销',
    data: { amount: 8000, days: 1, department: '战略部', level: 'P9', region: '华东', isForeign: false }
  },
  {
    id: uid('s'),
    name: '超长请假申请',
    data: { amount: 0, days: 12, department: '研发部', level: 'P6', region: '华北', isForeign: false }
  },
  {
    id: uid('s'),
    name: '涉外小额报销',
    data: { amount: 800, days: 1, department: '市场部', level: 'P5', region: '海外', isForeign: true }
  },
  {
    id: uid('s'),
    name: '特大额报销',
    data: { amount: 50000, days: 2, department: '战略部', level: 'P8', region: '华南', isForeign: false }
  }
];

/** 供新增样例使用的空白数据模板 */
export function emptySampleData(): Record<string, SampleValue> {
  return {
    amount: 0,
    days: 0,
    department: '',
    level: '',
    region: '',
    isForeign: false
  };
}
