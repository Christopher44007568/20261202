/**
 * 字段值三态模型：
 * - empty：未填写（空值），与真实的 0 严格区分
 * - value：真实值，0 是合法数据
 * - exception：异常值，保留原始录入与原因说明
 */
export type Scalar = string | number | boolean;

export type FieldValue =
  | { kind: 'empty' }
  | { kind: 'value'; value: Scalar }
  | { kind: 'exception'; reason: string; raw?: Scalar };

export const EMPTY: FieldValue = { kind: 'empty' };

export function valueOf(v: FieldValue): Scalar | undefined {
  return v.kind === 'value' ? v.value : undefined;
}

export function isRealZero(v: FieldValue): boolean {
  return v.kind === 'value' && v.value === 0;
}

export function sameValue(a: FieldValue, b: FieldValue): boolean {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'empty':
      return true;
    case 'value':
      return a.value === (b as { value: Scalar }).value;
    case 'exception':
      const bb = b as { reason: string; raw?: Scalar };
      return a.reason === bb.reason && a.raw === bb.raw;
  }
}

export function displayValue(v: FieldValue): string {
  switch (v.kind) {
    case 'empty':
      return '（空）';
    case 'value':
      return String(v.value);
    case 'exception':
      return `异常：${v.reason}${v.raw !== undefined ? `（原始录入 ${v.raw}）` : ''}`;
  }
}

/** 采集记录字段名 */
export const FIELDS = [
  'objectId',
  'visitStep',
  'location',
  'container',
  'condition',
  'collectedAt',
  'processedAt',
  'durationMin',
  'overLimit',
  'quantity',
  'exceptionNote',
] as const;

export type FieldName = (typeof FIELDS)[number];

/** 派生字段（由其他字段计算得出，不直接编辑） */
export const DERIVED_FIELDS: readonly FieldName[] = ['durationMin', 'overLimit'];

export type FieldMap = Partial<Record<FieldName, FieldValue>>;

export interface SampleRecord {
  id: string;
  sessionId: string;
  createdAt: number;
  deleted?: boolean;
}

export interface Session {
  id: string;
  title: string;
  createdAt: number;
  status: 'draft' | 'committed';
}

export const VISIT_STEPS = ['筛选', '基线', '随访1', '随访2', '末次访视'] as const;
export const CONTAINERS = ['冻存管', 'EDTA抗凝管', '血清管', '干冰运输盒'] as const;
export const CONDITIONS = ['常温', '2-8°C', '-20°C', '-80°C'] as const;

/** 处理时长上限（分钟），用于派生字段 overLimit */
export const DURATION_LIMIT_MIN = 120;
