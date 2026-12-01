import { sampleRouteA, sampleRouteB } from "../data/sampleRoutes.ts";
import { validateDag } from "../engine/schedule.ts";
import type { ProductionRoute } from "../engine/types.ts";
import type { AppAction, AppState, HistorySnapshot, LockEntry, ViewState } from "./types.ts";

const HISTORY_LIMIT = 50;

export function createInitialState(): AppState {
  const routes: Record<string, ProductionRoute> = {
    [sampleRouteA.id]: structuredClone(sampleRouteA),
    [sampleRouteB.id]: structuredClone(sampleRouteB),
  };
  const view: ViewState = {
    activeRouteId: sampleRouteA.id,
    diffDirection: "AtoB",
    previewEnabled: true,
    filterKind: "all",
  };
  return {
    routes,
    routeOrder: [sampleRouteA.id, sampleRouteB.id],
    view,
    locks: [],
    alignment: null,
    preview: null,
    scheduleCache: {},
    past: [],
    future: [],
  };
}

function snapshot(state: AppState): HistorySnapshot {
  return {
    routes: structuredClone(state.routes),
    view: structuredClone(state.view),
    locks: structuredClone(state.locks),
  };
}

/** 可撤销动作统一在此入栈，并清空 redo 分支。 */
function commit(state: AppState, next: Pick<AppState, "routes" | "view" | "locks">): AppState {
  const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
  return {
    ...state,
    ...next,
    past,
    future: [],
  };
}

function toggleLock(locks: LockEntry[], entry: Omit<LockEntry, "lockedAt">): LockEntry[] {
  const existing = locks.find((lock) => lock.pairKey === entry.pairKey);
  if (existing) {
    return locks.filter((lock) => lock.pairKey !== entry.pairKey);
  }
  return [...locks, { ...entry, offsetMin: 0, lockedAt: Date.now() }];
}

function updateLockOffset(locks: LockEntry[], pairKey: string, offsetMin: number): LockEntry[] {
  return locks.map((lock) =>
    lock.pairKey === pairKey
      ? { ...lock, offsetMin: Math.max(0, Math.round(offsetMin)) }
      : lock,
  );
}

function editPredecessor(
  route: ProductionRoute,
  stepId: string,
  predecessorId: string,
  include: boolean,
): ProductionRoute {
  const current = new Set(route.predecessors[stepId] ?? []);
  if (include) current.add(predecessorId);
  else current.delete(predecessorId);
  const predecessors = {
    ...route.predecessors,
    [stepId]: [...current],
  };
  const next: ProductionRoute = {
    ...structuredClone(route),
    version: route.version + 1,
    predecessors,
  };
  // 不允许制造环路或悬空引用，调用方据此阻止提交。
  return next;
}

export function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "hydrate":
      return action.state;

    case "switchRoute":
      return commit(state, {
        routes: state.routes,
        locks: state.locks,
        view: { ...state.view, activeRouteId: action.routeId },
      });

    case "setDiffDirection":
      return commit(state, {
        routes: state.routes,
        locks: state.locks,
        view: { ...state.view, diffDirection: action.direction },
      });

    case "togglePreview":
      // 纯视图开关不进入历史栈，避免污染撤销序列。
      return { ...state, view: { ...state.view, previewEnabled: action.enabled } };

    case "setFilter":
      return { ...state, view: { ...state.view, filterKind: action.kind } };

    case "toggleLock":
      return commit(state, {
        routes: state.routes,
        view: state.view,
        locks: toggleLock(state.locks, action.entry),
      });

    case "setLockOffset":
      return commit(state, {
        routes: state.routes,
        view: state.view,
        locks: updateLockOffset(state.locks, action.pairKey, action.offsetMin),
      });

    case "clearLocks":
      return commit(state, { routes: state.routes, view: state.view, locks: [] });

    case "editPredecessor": {
      const route = state.routes[action.routeId];
      if (!route) return state;
      const candidate = editPredecessor(
        route,
        action.stepId,
        action.predecessorId,
        action.include,
      );
      if (validateDag(candidate).length > 0) return state;
      return commit(state, {
        routes: { ...state.routes, [action.routeId]: candidate },
        view: state.view,
        locks: state.locks,
      });
    }

    case "replaceRoute": {
      const candidate: ProductionRoute = {
        ...action.route,
        version: action.route.version + 1,
      };
      if (validateDag(candidate).length > 0) return state;
      return commit(state, {
        routes: { ...state.routes, [candidate.id]: candidate },
        view: state.view,
        locks: state.locks,
      });
    }

    case "resetAll":
      return createInitialState();

    case "undo": {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      const currentSnapshot = snapshot(state);
      return {
        ...state,
        routes: structuredClone(previous.routes),
        view: structuredClone(previous.view),
        locks: structuredClone(previous.locks),
        past: state.past.slice(0, -1),
        future: [currentSnapshot, ...state.future].slice(0, HISTORY_LIMIT),
      };
    }

    case "redo": {
      const nextSnapshot = state.future[0];
      if (!nextSnapshot) return state;
      const currentSnapshot = snapshot(state);
      return {
        ...state,
        routes: structuredClone(nextSnapshot.routes),
        view: structuredClone(nextSnapshot.view),
        locks: structuredClone(nextSnapshot.locks),
        past: [...state.past, currentSnapshot].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
      };
    }

    default:
      return state;
  }
}

/** 供 reducer 外部做提交前校验。 */
export function wouldCreateCycle(route: ProductionRoute, stepId: string, predecessorId: string, include: boolean): boolean {
  const candidate = editPredecessor(route, stepId, predecessorId, include);
  return validateDag(candidate).length > 0;
}
