import { describe, expect, it } from "vitest";
import { createInitialState, reducer } from "../reducer.ts";
import { memoizedSchedule, resetRecomputeCounters, selectPreview } from "../selectors.ts";
import type { AppState } from "../types.ts";

function edit(state: AppState, routeId: string, stepId: string, predecessorId: string, include: boolean): AppState {
  return reducer(state, { type: "editPredecessor", routeId, stepId, predecessorId, include });
}

describe("reducer 历史栈", () => {
  it("编辑、撤销、重做按快照恢复视图与锁定", () => {
    let state = createInitialState();
    const routeB = state.routeOrder[1]!;
    const beforeVersion = state.routes[routeB]!.version;

    state = edit(state, routeB, "b5", "b2", true);
    expect(state.routes[routeB]!.version).toBe(beforeVersion + 1);
    expect(state.past).toHaveLength(1);
    expect(state.future).toHaveLength(0);

    state = reducer(state, { type: "switchRoute", routeId: routeB });
    expect(state.view.activeRouteId).toBe(routeB);

    // 连续撤销：先恢复路线切换视图，再恢复前置关系。
    state = reducer(state, { type: "undo" });
    expect(state.view.activeRouteId).toBe(state.routeOrder[0]);
    state = reducer(state, { type: "undo" });
    expect(state.routes[routeB]!.version).toBe(beforeVersion);
    expect(state.future).toHaveLength(2);

    // 重做后结构变更回到最新状态。
    state = reducer(state, { type: "redo" });
    state = reducer(state, { type: "redo" });
    expect(state.routes[routeB]!.version).toBe(beforeVersion + 1);
    expect(state.view.activeRouteId).toBe(routeB);
  });

  it("会形成环路的前置编辑被拒绝", () => {
    const state = createInitialState();
    const routeA = state.routeOrder[0]!;
    const next = edit(state, routeA, "a2", "a4", true);
    expect(next).toBe(state);
  });

  it("撤销后锁定状态恢复", () => {
    let state = createInitialState();
    const pairKey = "a1->b1";
    state = reducer(state, {
      type: "toggleLock",
      entry: {
        pairKey,
        leftRouteId: "route-A",
        leftStepId: "a1",
        rightRouteId: "route-B",
        rightStepId: "b1",
        offsetMin: 0,
      },
    });
    expect(state.locks).toHaveLength(1);
    state = reducer(state, { type: "undo" });
    expect(state.locks).toHaveLength(0);
    state = reducer(state, { type: "redo" });
    expect(state.locks).toHaveLength(1);
  });
});

describe("按需重算与缓存恢复", () => {
  it("仅修改一条前置关系时，只有所属路线重算，撤销后命中缓存", () => {
    resetRecomputeCounters();
    let state = createInitialState();

    // 首次选择：两条路线都需要计算（来源路线用于取锁定时间窗）。
    const first = selectPreview(state);
    state = { ...state, scheduleCache: first.cache };
    const cacheAfterFirst = first.cache;
    const keysAfterFirst = Object.keys(cacheAfterFirst);
    expect(keysAfterFirst.length).toBeGreaterThan(0);

    // 未做任何变更再次选择：全部缓存命中，无新键。
    const second = selectPreview(state);
    expect(Object.keys(second.cache)).toHaveLength(keysAfterFirst.length);
    expect(second.recomputedRouteIds).toEqual([]);

    // 修改 B 路线的一条前置关系。
    const routeB = state.routeOrder[1]!;
    const edited = edit(state, routeB, "b5", "b2", true);
    const third = selectPreview(edited);
    expect(third.recomputedRouteIds).toEqual([routeB]);

    // 撤销后 B 路线恢复旧指纹，旧缓存键仍然存在并被命中。
    const undone = reducer(edited, { type: "undo" });
    const fourth = selectPreview({ ...undone, scheduleCache: third.cache });
    expect(fourth.recomputedRouteIds).toEqual([]);
    expect(fourth.preview.projected.makespanMin)
      .toBe(second.preview.projected.makespanMin);
  });

  it("memoizedSchedule 以指纹为键，相同输入返回同一结果对象", () => {
    resetRecomputeCounters();
    const state = createInitialState();
    const route = state.routes[state.routeOrder[0]!]!;
    const first = memoizedSchedule(route, {}, {});
    expect(first.hit).toBe(false);
    const second = memoizedSchedule(route, {}, first.cache);
    expect(second.hit).toBe(true);
    expect(second.result).toBe(first.result);
  });

  it("锁定步骤改变目标路线时间窗并可被撤销恢复", () => {
    let state = createInitialState();
    const before = selectPreview(state);
    state = { ...state, scheduleCache: before.cache };

    state = reducer(state, {
      type: "toggleLock",
      entry: {
        pairKey: "a1->b1",
        leftRouteId: "route-A",
        leftStepId: "a1",
        rightRouteId: "route-B",
        rightStepId: "b1",
        offsetMin: 0,
      },
    });
    // 通过偏移给 b1 一个显著晚于基线的锁定时间窗。
    state = reducer(state, { type: "setLockOffset", pairKey: "a1->b1", offsetMin: 60 });
    const locked = selectPreview(state);
    const b1Window = locked.preview.projected.steps.find((s) => s.stepId === "b1");
    expect(b1Window?.pinned).toBe(true);

    // 撤销偏移与锁定两次提交后，恢复无锁定基线。
    const undone = reducer(reducer(state, { type: "undo" }), { type: "undo" });
    const restored = selectPreview({ ...undone, scheduleCache: locked.cache });
    const restoredWindow = restored.preview.projected.steps.find((s) => s.stepId === "b1");
    expect(restoredWindow?.pinned).toBe(false);
    expect(restored.preview.lockedStepIds).toEqual([]);
  });
});
