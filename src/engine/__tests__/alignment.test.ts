import { describe, expect, it } from "vitest";
import { alignRoutes, diffSteps, stepSignature } from "../alignment.ts";
import { sampleRouteA, sampleRouteB } from "../../data/sampleRoutes.ts";
import type { ProductionRoute, RouteStep } from "../types.ts";

function makeStep(overrides: Partial<RouteStep> & { id: string }): RouteStep {
  return {
    name: overrides.id,
    equipment: "EQ-X",
    tools: [],
    roles: [],
    blockers: [],
    durationMin: 10,
    ...overrides,
  };
}

describe("stepSignature", () => {
  it("名称与 id 不参与签名，工具/角色顺序不影响结果", () => {
    const a = makeStep({ id: "x1", name: "同名", tools: ["T1", "T2"], roles: ["R2", "R1"] });
    const b = makeStep({ id: "x2", name: "另一个名字", tools: ["T2", "T1"], roles: ["R1", "R2"] });
    expect(stepSignature(a)).toBe(stepSignature(b));
  });

  it("阻塞条件差异会改变签名", () => {
    const a = makeStep({ id: "x1", blockers: [{ kind: "首检", code: "F1" }] });
    const b = makeStep({ id: "x2", blockers: [{ kind: "首检", code: "F2" }] });
    expect(stepSignature(a)).not.toBe(stepSignature(b));
  });
});

describe("alignRoutes 样例路线", () => {
  const result = alignRoutes(sampleRouteA, sampleRouteB);

  it("可复用步骤：来料核对、回流焊接、AOI 外观检查、包装入库", () => {
    const reusable = result.pairs.filter((p) => p.kind === "reusable").map((p) => [p.leftId, p.rightId]);
    expect(reusable).toContainEqual(["a1", "b1"]);
    expect(reusable).toContainEqual(["a3", "b3"]);
    expect(reusable).toContainEqual(["a8", "b8"]);
    expect(reusable).toContainEqual(["a10", "b10"]);
  });

  it("重名“外观检查”不会错配：QC-01 对 QC-01，QC-02 对 QC-02", () => {
    const qc01 = result.pairs.find((p) => p.leftId === "a7");
    const qc02 = result.pairs.find((p) => p.leftId === "a8");
    expect(qc01?.rightId).toBe("b7");
    expect(qc02?.rightId).toBe("b8");
    expect(qc01?.kind).toBe("conflict");
    expect(qc02?.kind).toBe("reusable");
  });

  it("同设备不同顺序的装配步骤按设备稳定对齐（不因先后顺序错配）", () => {
    const shellPair = result.pairs.find((p) => p.leftId === "a5");
    const boardPair = result.pairs.find((p) => p.leftId === "a4");
    expect(shellPair?.rightId).toBe("b4");
    expect(boardPair?.rightId).toBe("b5");
    expect(shellPair?.nameMismatch).toBe(false);
    expect(boardPair?.nameMismatch).toBe(false);
  });

  it("冲突步骤给出字段级差异", () => {
    const smt = result.pairs.find((p) => p.leftId === "a2");
    expect(smt?.kind).toBe("conflict");
    const fields = smt?.diffs.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(["tools", "roles", "blockers", "durationMin"]));
  });

  it("左独有步骤被标记移除，右独有步骤被标记新增", () => {
    expect(result.removedLeftIds).toEqual(["a9"]);
    expect(result.addedRightIds).toEqual(["b9"]);
  });

  it("每道步骤恰好参与一次配对或进入未匹配列表", () => {
    const pairedLeft = result.pairs.map((p) => p.leftId);
    const pairedRight = result.pairs.map((p) => p.rightId);
    expect(new Set(pairedLeft).size).toBe(pairedLeft.length);
    expect(new Set(pairedRight).size).toBe(pairedRight.length);
    expect([...pairedLeft, ...result.removedLeftIds].sort())
      .toEqual(sampleRouteA.steps.map((s) => s.id).sort());
    expect([...pairedRight, ...result.addedRightIds].sort())
      .toEqual(sampleRouteB.steps.map((s) => s.id).sort());
  });
});

describe("alignRoutes 重复步骤稳定性", () => {
  it("同签名重复步骤按出现顺序一一配对，不跨序号错配", () => {
    const left: ProductionRoute = {
      id: "L",
      product: "L",
      routeName: "L",
      version: 1,
      steps: [
        makeStep({ id: "l1", name: "重复", equipment: "E1" }),
        makeStep({ id: "l2", name: "重复", equipment: "E1" }),
      ],
      predecessors: { l1: [], l2: ["l1"] },
    };
    const right: ProductionRoute = {
      id: "R",
      product: "R",
      routeName: "R",
      version: 1,
      steps: [
        makeStep({ id: "r1", name: "重复", equipment: "E1" }),
        makeStep({ id: "r2", name: "重复", equipment: "E1" }),
      ],
      predecessors: { r1: [], r2: ["r1"] },
    };
    const result = alignRoutes(left, right);
    expect(result.pairs).toHaveLength(2);
    expect(result.pairs[0]).toMatchObject({ leftId: "l1", rightId: "r1", kind: "reusable" });
    expect(result.pairs[1]).toMatchObject({ leftId: "l2", rightId: "r2", kind: "reusable" });
  });

  it("不同设备的重名步骤不会互相配对", () => {
    const left: ProductionRoute = {
      id: "L",
      product: "L",
      routeName: "L",
      version: 1,
      steps: [makeStep({ id: "l1", name: "检查", equipment: "EA" })],
      predecessors: { l1: [] },
    };
    const right: ProductionRoute = {
      id: "R",
      product: "R",
      routeName: "R",
      version: 1,
      steps: [makeStep({ id: "r1", name: "检查", equipment: "EB" })],
      predecessors: { r1: [] },
    };
    const result = alignRoutes(left, right);
    expect(result.pairs).toHaveLength(0);
    expect(result.removedLeftIds).toEqual(["l1"]);
    expect(result.addedRightIds).toEqual(["r1"]);
  });
});

describe("diffSteps", () => {
  it("无差异时返回空数组", () => {
    const step = makeStep({ id: "x", equipment: "E", tools: ["T"], roles: ["R"], durationMin: 5 });
    expect(diffSteps(step, { ...step, id: "y" })).toEqual([]);
  });
});
