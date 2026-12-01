import {
  DURATION_LIMIT_MIN,
  EMPTY,
  type FieldMap,
  type FieldName,
  type FieldValue,
} from './model.js';

export interface DerivedSpec {
  deps: readonly FieldName[];
  compute: (get: (f: FieldName) => FieldValue) => FieldValue;
}

function minutesBetween(from: FieldValue, to: FieldValue): FieldValue {
  if (from.kind === 'exception') return { kind: 'exception', reason: `采集时间异常：${from.reason}` };
  if (to.kind === 'exception') return { kind: 'exception', reason: `处理时间异常：${to.reason}` };
  if (from.kind === 'empty' || to.kind === 'empty') return EMPTY;
  const a = Date.parse(String(from.value));
  const b = Date.parse(String(to.value));
  if (Number.isNaN(a) || Number.isNaN(b)) {
    return { kind: 'exception', reason: '时间格式无法解析', raw: String(to.value) };
  }
  return { kind: 'value', value: Math.round((b - a) / 60000) };
}

/** 派生规则：durationMin 依赖两个时间；overLimit 依赖 durationMin */
export const DERIVED_SPECS: Partial<Record<FieldName, DerivedSpec>> = {
  durationMin: {
    deps: ['collectedAt', 'processedAt'],
    compute: (get) => minutesBetween(get('collectedAt'), get('processedAt')),
  },
  overLimit: {
    deps: ['durationMin'],
    compute: (get) => {
      const d = get('durationMin');
      if (d.kind === 'empty') return EMPTY;
      if (d.kind === 'exception') return { kind: 'exception', reason: `时长异常：${d.reason}` };
      return { kind: 'value', value: Number(d.value) > DURATION_LIMIT_MIN };
    },
  },
};

/**
 * 只重算受变更影响的派生字段（按依赖拓扑序）。
 * 返回实际被重算的字段名，其它字段一律不动。
 */
export function recomputeAffected(fields: FieldMap, changed: FieldName[]): FieldName[] {
  const recomputed: FieldName[] = [];
  let frontier = new Set<FieldName>(changed);
  // 拓扑层级推进：每轮只处理直接依赖当前 frontier 的派生字段
  for (let guard = 0; guard < 16 && frontier.size > 0; guard++) {
    const next = new Set<FieldName>();
    for (const [name, spec] of Object.entries(DERIVED_SPECS) as [FieldName, DerivedSpec][]) {
      if (recomputed.includes(name)) continue;
      if (!spec.deps.some((d) => frontier.has(d))) continue;
      fields[name as FieldName] = spec.compute((f) => fields[f] ?? EMPTY);
      recomputed.push(name as FieldName);
      next.add(name as FieldName);
    }
    frontier = next;
  }
  return recomputed;
}
