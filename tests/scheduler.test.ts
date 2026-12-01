import { describe, expect, it } from 'vitest';
import { analyzePlan, getDescendantIds } from '../src/model/scheduler';
import { cloneSampleData } from '../src/model/sample-data';
import type { PlannerData } from '../src/model/types';

function withCapacity(data: PlannerData, resourceId: string, capacity: number): PlannerData {
  return {
    ...data,
    resources: data.resources.map((resource) =>
      resource.id === resourceId ? { ...resource, capacity } : resource,
    ),
  };
}

function cancel(data: PlannerData, stepId: string): PlannerData {
  return {
    ...data,
    steps: data.steps.map((step) =>
      step.id === stepId ? { ...step, status: 'cancelled' } : step,
    ),
  };
}

describe('实验步骤依赖规划器', () => {
  it('按拓扑层级生成 5 个并行批次', () => {
    const data = cloneSampleData();
    const analysis = analyzePlan(data);

    expect(analysis.batches).toHaveLength(5);
    expect(analysis.batches[0]?.steps.map((record) => record.step.id)).toEqual(['A']);
    expect(analysis.batches[1]?.steps.map((record) => record.step.id)).toEqual(['B', 'C']);
    expect(analysis.batches[4]?.steps.map((record) => record.step.id)).toEqual(['H']);
  });

  it('测序仪容量变化后重算关键路径', () => {
    const singleSequencer = analyzePlan(cloneSampleData());
    const dualSequencer = analyzePlan(withCapacity(cloneSampleData(), 'sequencer', 2));

    expect(singleSequencer.projectDuration).toBe(181);
    expect(singleSequencer.criticalPath).toEqual(['A', 'C', 'E', 'G', 'H']);
    expect(singleSequencer.conflicts).toHaveLength(2);

    expect(dualSequencer.projectDuration).toBe(143);
    expect(dualSequencer.criticalPath).toEqual(['A', 'B', 'D', 'F', 'H']);
    expect(dualSequencer.conflicts).toHaveLength(0);
  });

  it('取消步骤后保留全部后继并允许它们重新排程', () => {
    const data = cancel(cloneSampleData(), 'A');
    const analysis = analyzePlan(data);
    const descendants = getDescendantIds(data, 'A');

    expect(descendants).toHaveLength(7);
    expect(analysis.scheduled).toHaveLength(data.steps.length);
    for (const id of descendants) {
      expect(analysis.byId.has(id)).toBe(true);
      expect(analysis.byId.get(id)?.cancelled).toBe(false);
    }

    expect(analysis.byId.get('A')?.cancelled).toBe(true);
    expect(analysis.byId.get('B')?.overlookedPrerequisites).toEqual(['A']);
    expect(analysis.byId.get('B')?.start).toBe(0);
    expect(analysis.criticalPath).not.toContain('A');
    expect(analysis.projectDuration).toBe(169);
  });
});
