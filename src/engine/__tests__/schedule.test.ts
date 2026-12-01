import { describe, expect, it } from "vitest";
import { diffSchedules, scheduleRoute, validateDag, type Pins } from "../schedule.ts";
import { sampleRouteA, sampleRouteB } from "../../data/sampleRoutes.ts";
import type { ProductionRoute, RouteStep } from "../types.ts";

function step(id: string, equipment: string, durationMin: number): RouteStep {
  return {
    id,
    name: id,
    equipment,
    tools: [],
    roles: [],
    blockers: [],
    durationMin,
  };
}

function route(overrides: Partial<ProductionRoute>): ProductionRoute {
  return {
    id: "r",
    product: "p",
    routeName: "r",
    version: 1,
    steps: [],
    predecessors: {},
    ...overrides,
  };
}

describe("validateDag", () => {
  it("检测环路", () => {
    const cyclic = route({
      steps: [step("s1", "E", 5), step("s2", "E", 5)],
      predecessors: { s1: ["s2"], s2: ["s1"] },
    });
    const issues = validateDag(cyclic);
    expect(issues.some((i) => i.type === "cycle")).toBe(true);
  });

  it("检测悬空前置引用", () => {
    const dangling = route({
      steps: [step("s1", "E", 5)],
      predecessors: { s1: ["ghost"] },
    });
    expect(validateDag(dangling).some((i) => i.type === "dangling")).toBe(true);
  });

  it("样例路线均为合法 DAG", () => {
    expect(validateDag(sampleRouteA)).toEqual([]);
    expect(validateDag(sampleRouteB)).toEqual([]);
  });
});

describe("scheduleRoute", () => {
  it("同设备步骤串行，不同设备可并行", () => {
    const r = route({
      steps: [
        step("s1", "EA", 10),
        step("s2", "EA", 5),
        step("s3", "EB", 8),
      ],
      predecessors: { s1: [], s2: ["s1"], s3: [] },
    });
    const result = scheduleRoute(r, { recomputeCount: 1 });
    const windowOf = (id: string) => result.steps.find((s) => s.stepId === id)!;
    expect(windowOf("s1")).toMatchObject({ startMin: 0, endMin: 10 });
    expect(windowOf("s2")).toMatchObject({ startMin: 10, endMin: 15 });
    expect(windowOf("s3")).toMatchObject({ startMin: 0, endMin: 8 });
    expect(result.makespanMin).toBe(15);
  });

  it("前置约束驱动开始时间", () => {
    const r = route({
      steps: [step("s1", "EA", 10), step("s2", "EB", 4), step("s3", "EC", 6)],
      predecessors: { s1: [], s2: ["s1"], s3: ["s2"] },
    });
    const result = scheduleRoute(r, { recomputeCount: 1 });
    const s3 = result.steps.find((s) => s.stepId === "s3")!;
    expect(s3.startMin).toBe(14);
    expect(s3.endMin).toBe(20);
  });

  it("锁定步骤按其时间窗钉住，并推迟后续同设备任务", () => {
    const r = route({
      steps: [step("s1", "EA", 10), step("s2", "EA", 5)],
      predecessors: { s1: [], s2: ["s1"] },
    });
    const pins: Pins = { s1: { startMin: 30, endMin: 40 } };
    const result = scheduleRoute(r, { recomputeCount: 1, pins });
    const s1 = result.steps.find((s) => s.stepId === "s1")!;
    const s2 = result.steps.find((s) => s.stepId === "s2")!;
    expect(s1.pinned).toBe(true);
    expect(s1.startMin).toBe(30);
    expect(s2.startMin).toBe(40);
  });

  it("样例路线可完整排程且无告警", () => {
    const a = scheduleRoute(sampleRouteA, { recomputeCount: 1 });
    const b = scheduleRoute(sampleRouteB, { recomputeCount: 1 });
    expect(a.warnings).toEqual([]);
    expect(b.warnings).toEqual([]);
    expect(a.makespanMin).toBeGreaterThan(0);
    expect(b.makespanMin).toBeGreaterThan(a.makespanMin);
  });
});

describe("diffSchedules", () => {
  it("报告被推迟的步骤与工期增量", () => {
    const r = route({
      steps: [step("s1", "EA", 10), step("s2", "EA", 5)],
      predecessors: { s1: [], s2: ["s1"] },
    });
    const baseline = scheduleRoute(r, { recomputeCount: 1 });
    const projected = scheduleRoute(r, {
      recomputeCount: 2,
      pins: { s1: { startMin: 20, endMin: 30 } },
    });
    const diff = diffSchedules(baseline, projected);
    expect(diff.delayedStepIds).toEqual(["s1", "s2"]);
    expect(diff.deltaMakespanMin).toBe(20);
  });
});
