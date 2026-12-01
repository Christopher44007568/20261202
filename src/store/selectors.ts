import { alignRoutes, routeFingerprint } from "../engine/alignment.ts";
import { diffSchedules, scheduleRoute, type Pins } from "../engine/schedule.ts";
import type {
  AlignmentResult,
  ChangeoverPreview,
  ProductionRoute,
  ScheduleResult,
} from "../engine/types.ts";
import type { AppState, LockEntry, ScheduleCache } from "./types.ts";

/** 单条路线在当前会话中的实际引擎调用计数（仅随重算递增）。 */
const recomputeCounters = new Map<string, number>();

/** 测试或重置场景下清零计数。 */
export function resetRecomputeCounters(): void {
  recomputeCounters.clear();
}

export function getRecomputeCount(routeId: string): number {
  return recomputeCounters.get(routeId) ?? 0;
}

function cacheKey(route: ProductionRoute, pins: Pins): string {
  return `${routeFingerprint(route)}||pins=${JSON.stringify(pins)}`;
}

/**
 * 以结构指纹为键的排程备忘录。
 * 只有对应路线发生结构变更（version/指纹变化）才会真正调用引擎；
 * 撤销恢复旧指纹后直接命中缓存，布局、锁定与比较结果原样恢复。
 */
export function memoizedSchedule(
  route: ProductionRoute,
  pins: Pins,
  cache: ScheduleCache,
): { result: ScheduleResult; cache: ScheduleCache; hit: boolean } {
  const key = cacheKey(route, pins);
  const cached = cache[key];
  if (cached) {
    return { result: cached, cache, hit: true };
  }
  const nextCount = (recomputeCounters.get(route.id) ?? 0) + 1;
  recomputeCounters.set(route.id, nextCount);
  const result = scheduleRoute(route, { pins, recomputeCount: nextCount });
  const nextCache: ScheduleCache = { ...cache, [key]: result };
  return { result, cache: nextCache, hit: false };
}

export function getRoutesInDirection(state: AppState): {
  source: ProductionRoute;
  target: ProductionRoute;
} {
  const [firstId, secondId] = state.routeOrder;
  const first = state.routes[firstId!]!;
  const second = state.routes[secondId!]!;
  return state.view.diffDirection === "AtoB"
    ? { source: first, target: second }
    : { source: second, target: first };
}

export function selectAlignment(state: AppState): AlignmentResult {
  const { source, target } = getRoutesInDirection(state);
  return alignRoutes(source, target);
}

/** 把锁定记录转换为目标路线上的 pins（沿用来源步骤的时间窗）。 */
function buildPinsForTarget(
  state: AppState,
  target: ProductionRoute,
  source: ProductionRoute,
  cache: ScheduleCache,
): { pins: Pins; cache: ScheduleCache; lockedStepIds: string[] } {
  const { result: sourceSchedule, cache: nextCache } = memoizedSchedule(source, {}, cache);
  const sourceWindow = new Map(sourceSchedule.steps.map((s) => [s.stepId, s]));
  const pins: Pins = {};
  const lockedStepIds: string[] = [];
  for (const lock of state.locks) {
    const window = sourceWindow.get(lock.leftStepId);
    if (!window) continue;
    if (!target.steps.some((s) => s.id === lock.rightStepId)) continue;
    pins[lock.rightStepId] = {
      startMin: window.startMin + lock.offsetMin,
      endMin: window.endMin + lock.offsetMin,
    };
    lockedStepIds.push(lock.rightStepId);
  }
  return { pins, cache: nextCache, lockedStepIds };
}

export interface PreviewSelection {
  preview: ChangeoverPreview;
  cache: ScheduleCache;
  /** 本次选择过程中哪些路线真正触发了重算。 */
  recomputedRouteIds: string[];
}

/**
 * 计算换线预览。缓存按指纹命中，未变化的路线不会重算；
 * 修改一条前置关系时，只有其所属路线的指纹改变。
 */
export function selectPreview(state: AppState): PreviewSelection {
  const { source, target } = getRoutesInDirection(state);
  const recomputedRouteIds: string[] = [];
  let cache = state.scheduleCache;

  const baselineCall = memoizedSchedule(target, {}, cache);
  cache = baselineCall.cache;
  if (!baselineCall.hit) recomputedRouteIds.push(target.id);

  const pinBuild = buildPinsForTarget(state, target, source, cache);
  cache = pinBuild.cache;

  const projectedCall = memoizedSchedule(target, pinBuild.pins, cache);
  cache = projectedCall.cache;
  if (!projectedCall.hit) recomputedRouteIds.push(target.id);

  const diff = diffSchedules(baselineCall.result, projectedCall.result);
  const preview: ChangeoverPreview = {
    targetRouteId: target.id,
    baseline: baselineCall.result,
    projected: projectedCall.result,
    delayedStepIds: diff.delayedStepIds,
    deltaMakespanMin: diff.deltaMakespanMin,
    lockedStepIds: pinBuild.lockedStepIds,
  };
  return { preview, cache, recomputedRouteIds: [...new Set(recomputedRouteIds)] };
}

export function lockKeyForPair(leftStepId: string, rightStepId: string): string {
  return `${leftStepId}->${rightStepId}`;
}

export function findLockForPair(locks: LockEntry[], pairKey: string): LockEntry | undefined {
  return locks.find((lock) => lock.pairKey === pairKey);
}
