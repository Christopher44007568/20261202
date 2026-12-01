import type {
  Branch,
  Condition,
  ConditionNode,
  Graph,
  OverlapWarning,
  Sample,
  SampleValue
} from './types';

export const OPERATOR_LABELS: Record<Condition['operator'], string> = {
  eq: '等于',
  neq: '不等于',
  gt: '大于',
  gte: '大于等于',
  lt: '小于',
  lte: '小于等于',
  in: '属于',
  not_in: '不属于'
};

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

function asNumber(value: SampleValue | undefined): number | null {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return null;
}

/** 单个谓词对样例求值；字段缺失视为不满足 */
export function evalCondition(condition: Condition, data: Record<string, SampleValue>): boolean {
  const actual = data[condition.field];
  if (actual === undefined) return false;
  const expected = condition.value;

  switch (condition.operator) {
    case 'eq':
      return String(actual) === String(expected);
    case 'neq':
      return String(actual) !== String(expected);
    case 'in':
      return Array.isArray(expected) && expected.some((item) => String(item) === String(actual));
    case 'not_in':
      return Array.isArray(expected) && !expected.some((item) => String(item) === String(actual));
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const left = asNumber(actual);
      const right = asNumber(Array.isArray(expected) ? expected[0] : expected);
      if (left === null || right === null) return false;
      if (condition.operator === 'gt') return left > right;
      if (condition.operator === 'gte') return left >= right;
      if (condition.operator === 'lt') return left < right;
      return left <= right;
    }
    default:
      return false;
  }
}

/** 分支内条件以 AND 组合，全部满足才算命中 */
export function evalBranch(branch: Branch, data: Record<string, SampleValue>): boolean {
  if (branch.conditions.length === 0) return false;
  return branch.conditions.every((condition) => evalCondition(condition, data));
}

/** 返回命中的分支 id；全部未命中返回 null（走 fallback） */
export function matchBranch(
  node: ConditionNode,
  data: Record<string, SampleValue>
): string | null {
  for (const branch of node.branches) {
    if (evalBranch(branch, data)) return branch.id;
  }
  return null;
}

/**
 * 检测同一条件节点内互斥分支的重叠：
 * 对每对分支，找出同时满足两者的本地样例，并给出具体样例序号。
 */
export function findOverlaps(graph: Graph, samples: Sample[]): OverlapWarning[] {
  const warnings: OverlapWarning[] = [];
  for (const node of graph.nodes) {
    if (node.type !== 'condition' || node.branches.length < 2) continue;
    for (let i = 0; i < node.branches.length; i += 1) {
      for (let j = i + 1; j < node.branches.length; j += 1) {
        const branchA = node.branches[i];
        const branchB = node.branches[j];
        const sampleIndexes: number[] = [];
        samples.forEach((sample, index) => {
          if (evalBranch(branchA, sample.data) && evalBranch(branchB, sample.data)) {
            sampleIndexes.push(index + 1);
          }
        });
        if (sampleIndexes.length > 0) {
          warnings.push({
            nodeId: node.id,
            branchAId: branchA.id,
            branchBId: branchB.id,
            sampleIndexes
          });
        }
      }
    }
  }
  return warnings;
}

/** 条件的人类可读描述 */
export function describeCondition(condition: Condition): string {
  const target = Array.isArray(condition.value)
    ? `[${condition.value.join(', ')}]`
    : String(condition.value);
  return `${condition.field} ${OPERATOR_LABELS[condition.operator]} ${target}`;
}
