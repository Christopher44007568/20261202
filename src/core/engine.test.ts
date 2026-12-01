import { describe, expect, it } from 'vitest';
import { addSamples, addStratum, assignSample, lockSample, sendToPending, unassignSample, unlockSample } from './engine';
import { buildDemoState } from './demo';

function freshState() {
  const state = buildDemoState();
  const stratum = state.strata[0];
  const investigatorA = state.investigators[0];
  const investigatorB = state.investigators[1];
  const sample = state.samples.find((item) => item.stratumId === stratum.id)!;
  return { state, stratum, investigatorA, investigatorB, sample };
}

describe('assignSample 分配规则', () => {
  it('允许把未分配样本分给调查员', () => {
    const { state, sample, investigatorA } = freshState();
    const result = assignSample(state, {
      sampleId: sample.id,
      investigatorId: investigatorA.id,
      sessionId: 's1',
    });
    expect(result.ok).toBe(true);
    const updated = result.state.samples.find((item) => item.id === sample.id)!;
    expect(updated.investigatorId).toBe(investigatorA.id);
    expect(updated.status).toBe('assigned');
    expect(updated.version).toBe(sample.version + 1);
  });

  it('并行分配给不同调查员必须形成冲突且不覆盖原归属', () => {
    const { state, sample, investigatorA, investigatorB } = freshState();
    const first = assignSample(state, {
      sampleId: sample.id,
      investigatorId: investigatorA.id,
      sessionId: 'tab-1',
    });
    expect(first.ok).toBe(true);

    const second = assignSample(first.state, {
      sampleId: sample.id,
      investigatorId: investigatorB.id,
      sessionId: 'tab-2',
    });
    expect(second.ok).toBe(false);
    expect(second.error).toBe('conflict');
    const unchanged = second.state.samples.find((item) => item.id === sample.id)!;
    expect(unchanged.investigatorId).toBe(investigatorA.id);
    expect(second.state.conflicts).toHaveLength(1);
    expect(second.state.conflicts[0].competingInvestigatorId).toBe(investigatorB.id);
  });

  it('重复分配给同一调查员是幂等的，不记冲突', () => {
    const { state, sample, investigatorA } = freshState();
    const first = assignSample(state, {
      sampleId: sample.id,
      investigatorId: investigatorA.id,
      sessionId: 'tab-1',
    });
    const again = assignSample(first.state, {
      sampleId: sample.id,
      investigatorId: investigatorA.id,
      sessionId: 'tab-2',
    });
    expect(again.ok).toBe(true);
    expect(again.state.conflicts).toHaveLength(0);
  });

  it('模拟两个标签页并行分配：仓库以最新状态做 CAS，后提交方冲突而不是覆盖', () => {
    const { state, sample, investigatorA, investigatorB } = freshState();
    // 权威存储中的基线状态；两个标签页都可能持有它的旧副本
    let authoritative = structuredClone(state);

    // 标签页 1 先提交，权威状态更新
    const tab1Commit = assignSample(authoritative, {
      sampleId: sample.id,
      investigatorId: investigatorA.id,
      sessionId: 'tab-1',
    });
    expect(tab1Commit.ok).toBe(true);
    authoritative = tab1Commit.state;

    // 标签页 2 虽然持有旧副本，但仓库提交前重新读取权威状态再调用引擎
    const tab2Commit = assignSample(authoritative, {
      sampleId: sample.id,
      investigatorId: investigatorB.id,
      sessionId: 'tab-2',
    });
    expect(tab2Commit.ok).toBe(false);
    expect(tab2Commit.error).toBe('conflict');
    expect(tab2Commit.state.conflicts).toHaveLength(1);
    expect(authoritative.samples.find((item) => item.id === sample.id)?.investigatorId).toBe(
      investigatorA.id,
    );
  });

  it('分层配额已满时拒绝分配，强制分配才放行', () => {
    let state = buildDemoState();
    const stratum = state.strata[0];
    stratum.quota = 1;
    const samples = state.samples.filter((item) => item.stratumId === stratum.id);
    const first = assignSample(state, {
      sampleId: samples[0].id,
      investigatorId: state.investigators[0].id,
      sessionId: 's1',
    });
    state = first.state;
    const blocked = assignSample(state, {
      sampleId: samples[1].id,
      investigatorId: state.investigators[1].id,
      sessionId: 's2',
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toBe('quota');

    const forced = assignSample(state, {
      sampleId: samples[1].id,
      investigatorId: state.investigators[1].id,
      sessionId: 's2',
      force: true,
    });
    expect(forced.ok).toBe(true);
  });

  it('其他会话持有的锁会阻止分配，持锁会话自身可操作', () => {
    const { state, sample, investigatorA, investigatorB } = freshState();
    const locked = lockSample(state, sample.id, 'tab-1').state;
    const blocked = assignSample(locked, {
      sampleId: sample.id,
      investigatorId: investigatorB.id,
      sessionId: 'tab-2',
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toBe('locked');

    const ownerAssign = assignSample(locked, {
      sampleId: sample.id,
      investigatorId: investigatorA.id,
      sessionId: 'tab-1',
    });
    expect(ownerAssign.ok).toBe(true);
    expect(ownerAssign.state.samples.find((item) => item.id === sample.id)?.status).toBe('locked');
  });

  it('解锁后样本按归属回到 assigned / unassigned', () => {
    const { state, sample } = freshState();
    const locked = lockSample(state, sample.id, 'tab-1').state;
    const unlocked = unlockSample(locked, sample.id, 'tab-1').state;
    expect(unlocked.samples.find((item) => item.id === sample.id)?.status).toBe('unassigned');
  });

  it('待决样本取消分配后可重新参与配额统计', () => {
    const { state, sample, investigatorA } = freshState();
    const assigned = assignSample(state, {
      sampleId: sample.id,
      investigatorId: investigatorA.id,
      sessionId: 's1',
    }).state;
    const pending = sendToPending(assigned, sample.id, 'manual', null, 's1').state;
    expect(pending.samples.find((item) => item.id === sample.id)?.status).toBe('pending');
    const unassigned = unassignSample(pending, sample.id, 's1').state;
    expect(unassigned.samples.find((item) => item.id === sample.id)?.status).toBe('unassigned');
  });
});

describe('基础数据维护', () => {
  it('批量导入跳过重复编号与非法分层', () => {
    const state = buildDemoState();
    const stratumId = state.strata[0].id;
    const result = addSamples(state, [
      { code: 'UNIQUE-1', stratumId },
      { code: 'UNIQUE-1', stratumId },
      { code: 'UNIQUE-2', stratumId: 'missing-stratum' },
    ]);
    expect(result.data?.added).toBe(1);
    expect(result.data?.skipped).toContain('UNIQUE-1');
  });

  it('分层配额必须是非负整数', () => {
    const result = addStratum(buildDemoState(), '新层', -3);
    expect(result.ok).toBe(false);
    expect(result.error).toBe('invalid');
  });
});
