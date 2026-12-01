import type {
  ProductionRoute,
  ResourceUsage,
  ScheduleResult,
  ScheduledStep,
} from "./types.ts";
import { routeFingerprint } from "./alignment.ts";

/** 锁定步骤的时间窗：key 为步骤 id。 */
export type Pins = Record<string, { startMin: number; endMin: number }>;

export interface DagIssue {
  type: "cycle" | "dangling";
  stepId: string;
  message: string;
}

/** 校验前置关系：不允许悬空引用，不允许成环。 */
export function validateDag(route: ProductionRoute): DagIssue[] {
  const issues: DagIssue[] = [];
  const ids = new Set(route.steps.map((s) => s.id));
  const indegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();
  for (const step of route.steps) {
    indegree.set(step.id, 0);
    adjacency.set(step.id, []);
  }
  for (const [stepId, preds] of Object.entries(route.predecessors)) {
    if (!ids.has(stepId)) {
      issues.push({ type: "dangling", stepId, message: `步骤 ${stepId} 不存在却拥有前置关系` });
      continue;
    }
    for (const pred of preds) {
      if (!ids.has(pred)) {
        issues.push({ type: "dangling", stepId: pred, message: `步骤 ${stepId} 引用了不存在的前置 ${pred}` });
        continue;
      }
      adjacency.get(pred)!.push(stepId);
      indegree.set(stepId, (indegree.get(stepId) ?? 0) + 1);
    }
  }
  // Kahn 拓扑排序，剩余节点即处于环上。
  const queue = [...indegree.entries()].filter(([, deg]) => deg === 0).map(([id]) => id);
  let visited = 0;
  while (queue.length > 0) {
    const current = queue.shift()!;
    visited += 1;
    for (const next of adjacency.get(current) ?? []) {
      const degree = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, degree);
      if (degree === 0) queue.push(next);
    }
  }
  if (visited < route.steps.length) {
    for (const [id, deg] of indegree) {
      if (deg > 0) {
        issues.push({ type: "cycle", stepId: id, message: `步骤 ${id} 处于前置关系环路中` });
      }
    }
  }
  return issues;
}

/** Kahn 拓扑序，同层按步骤在路线中的序号排序，保证结果确定。 */
function topologicalOrder(route: ProductionRoute): string[] {
  const orderIndex = new Map(route.steps.map((s, i) => [s.id, i]));
  const indegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();
  for (const step of route.steps) {
    indegree.set(step.id, 0);
    adjacency.set(step.id, []);
  }
  for (const [stepId, preds] of Object.entries(route.predecessors)) {
    for (const pred of preds) {
      if (!indegree.has(pred) || !indegree.has(stepId)) continue;
      adjacency.get(pred)!.push(stepId);
      indegree.set(stepId, (indegree.get(stepId) ?? 0) + 1);
    }
  }
  const ready = route.steps.filter((s) => (indegree.get(s.id) ?? 0) === 0).map((s) => s.id);
  const result: string[] = [];
  while (ready.length > 0) {
    ready.sort((a, b) => (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0));
    const current = ready.shift()!;
    result.push(current);
    for (const next of adjacency.get(current) ?? []) {
      const degree = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, degree);
      if (degree === 0) ready.push(next);
    }
  }
  return result;
}

export interface ScheduleOptions {
  pins?: Pins;
  /** 引擎实际调用计数，由上层缓存层注入。 */
  recomputeCount: number;
}

/**
 * 列表调度：按拓扑序逐个安排步骤，开始时间取
 * max(前置结束时间, 同设备上一任务结束时间, 锁定开始时间)。
 * 锁定步骤强制占用其时间窗，并参与设备串行约束。
 */
export function scheduleRoute(
  route: ProductionRoute,
  options: ScheduleOptions,
): ScheduleResult {
  const warnings = validateDag(route).map((issue) => issue.message);
  const stepById = new Map(route.steps.map((s) => [s.id, s]));
  const order = topologicalOrder(route);
  const scheduled = new Map<string, ScheduledStep>();
  const equipmentTimeline = new Map<string, ResourceUsage[]>();
  const pins = options.pins ?? {};

  for (const stepId of order) {
    const step = stepById.get(stepId);
    if (!step) continue;
    const predecessorFinish = (route.predecessors[stepId] ?? [])
      .map((pred) => scheduled.get(pred)?.endMin ?? 0)
      .reduce((max, value) => Math.max(max, value), 0);
    const equipment = step.equipment;
    const timeline = equipmentTimeline.get(equipment) ?? [];
    const equipmentFreeAt = timeline.length > 0 ? timeline[timeline.length - 1]!.endMin : 0;
    const pin = pins[stepId];

    let startMin: number;
    let endMin: number;
    let pinned = false;
    if (pin) {
      startMin = Math.max(pin.startMin, predecessorFinish, equipmentFreeAt);
      endMin = startMin + step.durationMin;
      pinned = true;
    } else {
      startMin = Math.max(predecessorFinish, equipmentFreeAt);
      endMin = startMin + step.durationMin;
    }

    const scheduledStep: ScheduledStep = { stepId, startMin, endMin, pinned };
    scheduled.set(stepId, scheduledStep);
    timeline.push({ equipment, stepId, startMin, endMin });
    equipmentTimeline.set(equipment, timeline);
  }

  const steps = route.steps
    .map((s) => scheduled.get(s.id))
    .filter((value): value is ScheduledStep => value !== undefined);
  const equipmentUsage = [...equipmentTimeline.values()].flat();
  const makespanMin = steps.reduce((max, s) => Math.max(max, s.endMin), 0);

  return {
    routeId: route.id,
    version: route.version,
    makespanMin,
    steps,
    equipmentUsage,
    recomputeCount: options.recomputeCount,
    warnings,
    fingerprint: `${routeFingerprint(route)}||${JSON.stringify(pins)}`,
  };
}

/** 比较两条排程，返回被推迟的步骤与工期变化。 */
export function diffSchedules(
  baseline: ScheduleResult,
  projected: ScheduleResult,
): { delayedStepIds: string[]; deltaMakespanMin: number } {
  const baseStart = new Map(baseline.steps.map((s) => [s.stepId, s.startMin]));
  const delayedStepIds = projected.steps
    .filter((s) => s.startMin > (baseStart.get(s.stepId) ?? 0))
    .map((s) => s.stepId);
  return {
    delayedStepIds,
    deltaMakespanMin: projected.makespanMin - baseline.makespanMin,
  };
}
