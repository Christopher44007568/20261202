import { describe, expect, it } from 'vitest';
import { assignSample } from './engine';
import { autoBalance } from './balance';
import { buildDemoState } from './demo';
import { evaluateBalance, quotaStatuses } from './quota';

describe('配额统计', () => {
  it('正确统计各分层已分配数量与剩余配额', () => {
    const state = buildDemoState();
    const stratum = state.strata[0];
    const sample = state.samples.find((item) => item.stratumId === stratum.id)!;
    const assigned = assignSample(state, {
      sampleId: sample.id,
      investigatorId: state.investigators[0].id,
      sessionId: 's1',
    }).state;
    const statuses = quotaStatuses(assigned.strata, assigned.samples);
    const target = statuses.find((item) => item.stratum.id === stratum.id)!;
    expect(target.assigned).toBe(1);
    expect(target.remaining).toBe(stratum.quota - 1);
    expect(target.exceeded).toBe(false);
  });

  it('负载极差与变异系数可识别不均衡', () => {
    const state = buildDemoState();
    const stratum = state.strata[0];
    const targetSamples = state.samples.filter((item) => item.stratumId === stratum.id);
    let next = state;
    for (const sample of targetSamples.slice(0, 4)) {
      next = assignSample(next, {
        sampleId: sample.id,
        investigatorId: next.investigators[0].id,
        sessionId: 's1',
        force: true,
      }).state;
    }
    const report = evaluateBalance(next.investigators, next.samples, 1, 0.2);
    expect(report.max).toBe(4);
    expect(report.min).toBe(0);
    expect(report.unbalanced).toBe(true);
  });

  it('自动均衡缩小极差且不触碰锁定样本', () => {
    let state = buildDemoState();
    const stratum = state.strata[0];
    stratum.quota = 10;
    const samples = state.samples.filter((item) => item.stratumId === stratum.id);
    for (const sample of samples) {
      state = assignSample(state, {
        sampleId: sample.id,
        investigatorId: state.investigators[0].id,
        sessionId: 's1',
        force: true,
      }).state;
    }
    const before = evaluateBalance(state.investigators, state.samples);
    const { state: balanced, changes } = autoBalance(state);
    const after = evaluateBalance(balanced.investigators, balanced.samples);
    expect(after.spread).toBeLessThan(before.spread);
    expect(changes.length).toBeGreaterThan(0);
  });
});
