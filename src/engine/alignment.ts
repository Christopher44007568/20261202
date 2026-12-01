import type {
  AlignmentResult,
  FieldDiff,
  MatchedPair,
  ProductionRoute,
  RouteStep,
} from "./types.ts";

/** 规范化字符串数组，保证集合比较与顺序无关。 */
function sorted(values: string[]): string[] {
  return [...values].map((v) => v.trim()).filter(Boolean).sort();
}

function blockerKey(kind: string, code: string): string {
  return `${kind}::${code}`;
}

/**
 * 步骤的完整结构签名：设备 + 工具 + 人员角色 + 阻塞条件 + 时长。
 * 刻意不包含 id 与 name —— 重名步骤不会因此被错配。
 */
export function stepSignature(step: RouteStep): string {
  const tools = sorted(step.tools);
  const roles = sorted(step.roles);
  const blockers = sorted(
    step.blockers.map((b) => blockerKey(b.kind, b.code)),
  );
  return JSON.stringify({
    e: step.equipment,
    t: tools,
    r: roles,
    b: blockers,
    d: step.durationMin,
  });
}

/** 设备维度的粗粒度签名，用于第一阶段分桶。 */
function equipmentKey(step: RouteStep): string {
  return step.equipment;
}

function listDiff(field: FieldDiff["field"], label: string, from: string[], to: string[]): FieldDiff | null {
  const leftSet = new Set(sorted(from));
  const rightSet = new Set(sorted(to));
  const removed = [...leftSet].filter((v) => !rightSet.has(v));
  const added = [...rightSet].filter((v) => !leftSet.has(v));
  if (removed.length === 0 && added.length === 0) return null;
  return {
    field,
    label,
    from: removed.join("、") || "—",
    to: added.join("、") || "—",
  };
}

function blockerText(step: RouteStep): string[] {
  return sorted(step.blockers.map((b) => `${b.kind}(${b.code})`));
}

/** 计算两个已同设备配对步骤之间的字段差异。 */
export function diffSteps(left: RouteStep, right: RouteStep): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  if (left.equipment !== right.equipment) {
    diffs.push({ field: "equipment", label: "设备", from: left.equipment, to: right.equipment });
  }
  const tools = listDiff("tools", "工具", left.tools, right.tools);
  if (tools) diffs.push(tools);
  const roles = listDiff("roles", "人员角色", left.roles, right.roles);
  if (roles) diffs.push(roles);
  const blockers = listDiff("blockers", "阻塞条件", blockerText(left), blockerText(right));
  if (blockers) diffs.push(blockers);
  if (left.durationMin !== right.durationMin) {
    diffs.push({
      field: "durationMin",
      label: "作业时长",
      from: `${left.durationMin} 分钟`,
      to: `${right.durationMin} 分钟`,
    });
  }
  return diffs;
}

/** 路线结构指纹：关系或步骤变化即改变，供缓存与持久化校验使用。 */
export function routeFingerprint(route: ProductionRoute): string {
  const stepDigests = route.steps.map((s) => ({
    id: s.id,
    sig: stepSignature(s),
    name: s.name,
  }));
  const predDigest = Object.fromEntries(
    Object.entries(route.predecessors).map(([id, preds]) => [id, sorted(preds)]),
  );
  return JSON.stringify({ v: route.version, s: stepDigests, p: predDigest });
}

interface IndexedStep {
  index: number;
  step: RouteStep;
}

/**
 * 对齐两条路线的步骤。
 *
 * 两阶段匹配（全程不使用名称/id 作为依据）：
 * 1. 完整签名一致 → 可复用配对，同签名按出现顺序一一配对（正确处理重名/重复步骤）；
 * 2. 同设备桶内剩余步骤 → 冲突配对，按各自路线中的序号稳定配对；
 * 3. 仍未匹配 → 左为 removed，右为 added。
 */
export function alignRoutes(left: ProductionRoute, right: ProductionRoute): AlignmentResult {
  const leftIndexed: IndexedStep[] = left.steps.map((step, index) => ({ index, step }));
  const rightIndexed: IndexedStep[] = right.steps.map((step, index) => ({ index, step }));

  const pairs: MatchedPair[] = [];
  const consumedLeft = new Set<string>();
  const consumedRight = new Set<string>();

  // 阶段 1：完整签名一致的可复用配对。
  const leftBySignature = new Map<string, IndexedStep[]>();
  for (const item of leftIndexed) {
    const sig = stepSignature(item.step);
    const bucket = leftBySignature.get(sig);
    if (bucket) bucket.push(item);
    else leftBySignature.set(sig, [item]);
  }
  const rightBySignature = new Map<string, IndexedStep[]>();
  for (const item of rightIndexed) {
    const sig = stepSignature(item.step);
    const bucket = rightBySignature.get(sig);
    if (bucket) bucket.push(item);
    else rightBySignature.set(sig, [item]);
  }
  for (const [sig, leftBucket] of leftBySignature) {
    const rightBucket = rightBySignature.get(sig);
    if (!rightBucket) continue;
    const pairCount = Math.min(leftBucket.length, rightBucket.length);
    for (let i = 0; i < pairCount; i += 1) {
      const leftItem = leftBucket[i]!;
      const rightItem = rightBucket[i]!;
      consumedLeft.add(leftItem.step.id);
      consumedRight.add(rightItem.step.id);
      pairs.push({
        kind: "reusable",
        leftId: leftItem.step.id,
        rightId: rightItem.step.id,
        diffs: [],
        identical: true,
        nameMismatch: leftItem.step.name !== rightItem.step.name,
      });
    }
  }

  // 阶段 2：同设备的冲突配对（设备是排程互斥资源，不能跨设备匹配）。
  const leftByEquipment = new Map<string, IndexedStep[]>();
  for (const item of leftIndexed) {
    if (consumedLeft.has(item.step.id)) continue;
    const key = equipmentKey(item.step);
    const bucket = leftByEquipment.get(key);
    if (bucket) bucket.push(item);
    else leftByEquipment.set(key, [item]);
  }
  const rightByEquipment = new Map<string, IndexedStep[]>();
  for (const item of rightIndexed) {
    if (consumedRight.has(item.step.id)) continue;
    const key = equipmentKey(item.step);
    const bucket = rightByEquipment.get(key);
    if (bucket) bucket.push(item);
    else rightByEquipment.set(key, [item]);
  }
  for (const [equipment, leftBucket] of leftByEquipment) {
    const rightBucket = rightByEquipment.get(equipment);
    if (!rightBucket) continue;
    const pairCount = Math.min(leftBucket.length, rightBucket.length);
    for (let i = 0; i < pairCount; i += 1) {
      const leftItem = leftBucket[i]!;
      const rightItem = rightBucket[i]!;
      consumedLeft.add(leftItem.step.id);
      consumedRight.add(rightItem.step.id);
      pairs.push({
        kind: "conflict",
        leftId: leftItem.step.id,
        rightId: rightItem.step.id,
        diffs: diffSteps(leftItem.step, rightItem.step),
        identical: false,
        nameMismatch: leftItem.step.name !== rightItem.step.name,
      });
    }
  }

  // 输出按左路线序号稳定排序，保证重名步骤的并排位置可预测。
  pairs.sort((a, b) => {
    const leftIndex = (id: string) => left.steps.findIndex((s) => s.id === id);
    return leftIndex(a.leftId) - leftIndex(b.leftId);
  });

  const removedLeftIds = leftIndexed
    .filter((item) => !consumedLeft.has(item.step.id))
    .map((item) => item.step.id);
  const addedRightIds = rightIndexed
    .filter((item) => !consumedRight.has(item.step.id))
    .map((item) => item.step.id);

  return {
    pairs,
    removedLeftIds,
    addedRightIds,
    fingerprint: `${routeFingerprint(left)}||${routeFingerprint(right)}`,
  };
}
