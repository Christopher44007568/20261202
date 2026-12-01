import { describe, expect, it } from 'vitest';
import { assignSample } from './engine';
import { buildDemoState } from './demo';
import { buildPackage, mergePackage, parsePackage, serializePackage } from './handoff';

describe('交接包导出 / 解析', () => {
  it('导出后可无损解析', () => {
    const state = buildDemoState();
    const pkg = buildPackage(state, 'tester');
    const parsed = parsePackage(serializePackage(pkg));
    expect(parsed.samples).toHaveLength(pkg.samples.length);
    expect(parsed.format).toBe('sampling-handoff');
  });

  it('非法 JSON 与错误标识抛出中文错误', () => {
    expect(() => parsePackage('{bad json')).toThrow('合法 JSON');
    expect(() => parsePackage(JSON.stringify({ format: 'other' }))).toThrow('format');
  });
});

describe('mergePackage 合并规则', () => {
  it('同一样本归属不同调查员 -> 进入待决队列，不静默覆盖', () => {
    const local = buildDemoState();
    const stratum = local.strata[0];
    const invA = local.investigators[0];
    const invB = local.investigators[1];
    const sample = local.samples.find((item) => item.stratumId === stratum.id)!;

    const localAssigned = assignSample(local, {
      sampleId: sample.id,
      investigatorId: invA.id,
      sessionId: 'local',
    }).state;

    const remote = structuredClone(localAssigned);
    const remoteSample = remote.samples.find((item) => item.id === sample.id)!;
    remoteSample.investigatorId = invB.id;
    remoteSample.status = 'assigned';
    const pkg = buildPackage(remote, 'remote-tab');

    const { state: merged, report } = mergePackage(localAssigned, pkg);
    const after = merged.samples.find((item) => item.code === sample.code)!;
    expect(after.status).toBe('pending');
    expect(after.investigatorId).toBeNull();
    expect(after.pendingReason).toBe('duplicate');
    expect(report.conflicts).toHaveLength(1);
  });

  it('归属一致时保留原分配，不产生冲突', () => {
    const local = buildDemoState();
    const sample = local.samples[0];
    const assigned = assignSample(local, {
      sampleId: sample.id,
      investigatorId: local.investigators[0].id,
      sessionId: 'local',
    }).state;
    const pkg = buildPackage(structuredClone(assigned), 'remote');
    const { state: merged, report } = mergePackage(assigned, pkg);
    const after = merged.samples.find((item) => item.code === sample.code)!;
    expect(after.investigatorId).toBe(local.investigators[0].id);
    expect(report.conflicts).toHaveLength(0);
  });

  it('合并后分层配额超额，超额样本进入待决队列', () => {
    const local = buildDemoState();
    const stratum = local.strata[0];
    stratum.quota = 1;
    const samples = local.samples.filter((item) => item.stratumId === stratum.id);

    const remote = structuredClone(local);
    remote.samples = remote.samples.filter((item) => item.stratumId !== stratum.id);
    remote.samples.push(
      ...samples.slice(0, 2).map((sample) => ({
        ...structuredClone(sample),
        investigatorId: remote.investigators[0].id,
        status: 'assigned' as const,
      })),
    );
    const pkg = buildPackage(remote, 'remote');
    const { state: merged, report } = mergePackage(local, pkg);
    const assignedInStratum = merged.samples.filter(
      (item) => item.stratumId === stratum.id && item.investigatorId !== null,
    );
    expect(assignedInStratum.length).toBeLessThanOrEqual(1);
    expect(report.quotaExceeded[0]?.count).toBeGreaterThan(0);
  });

  it('外部调查员按姓名合并，不产生重复人员', () => {
    const local = buildDemoState();
    const before = local.investigators.length;
    const pkg = buildPackage(structuredClone(local), 'remote');
    const { state: merged } = mergePackage(local, pkg);
    expect(merged.investigators).toHaveLength(before);
  });
});
