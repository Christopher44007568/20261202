import { describe, expect, it } from 'vitest';
import { buildSampleModel, sampleInput } from '../src/lib/sample.js';
import { tracePath } from '../src/lib/tracer.js';
import { canDeleteField, validateModel } from '../src/lib/validation.js';
import { computeLayout } from '../src/lib/layout.js';

describe('路径追踪', () => {
  it('样例输入沿金卡 + App 命中数字专享礼包', () => {
    const model = buildSampleModel();
    const result = tracePath(model, sampleInput);
    expect(result.ok).toBe(true);
    expect(result.leaf.id).toBe('r3');
    expect(result.steps.map((step) => step.nodeId)).toEqual(['c1', 'c2']);
    expect(result.steps[0].branchLabel).toBe('高价值会员');
    expect(result.activeNodeIds).toContain('c2');
  });

  it('未命中显式分支时回落到默认分支', () => {
    const model = buildSampleModel();
    const result = tracePath(model, { f1: '普通', f2: '华北', f3: 'App', f4: 'iOS' });
    expect(result.ok).toBe(true);
    expect(result.leaf.id).toBe('r2');
    expect(result.steps[0].matchType).toBe('default');
  });

  it('调整分支顺序后命中新的高优先级分支', () => {
    const model = buildSampleModel();
    const c1 = model.nodes.c1;
    c1.branches = [
      { id: 'b12', label: '银卡会员', values: ['银卡'], childId: 'r1' },
      { id: 'b13', label: '金卡拦截', values: ['金卡'], childId: 'r4' },
      { id: 'b11', label: '高价值会员', values: ['金卡', '黑钻'], childId: 'c2' }
    ];
    const result = tracePath(model, sampleInput);
    expect(result.leaf.id).toBe('r4');
    expect(result.steps[0].branchLabel).toBe('金卡拦截');
  });

  it('无默认分支且取值未覆盖时返回无路可走', () => {
    const model = buildSampleModel();
    model.nodes.c1.defaultChildId = null;
    const result = tracePath(model, { f1: '普通', f2: '华北', f3: 'App', f4: 'iOS' });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('no-route');
  });
});

describe('配置诊断', () => {
  it('初始样例无错误：默认分支兜底未覆盖取值', () => {
    const model = buildSampleModel();
    const validation = validateModel(model);
    expect(validation.counts.errors).toBe(0);
    expect(validation.issues.some((issue) => issue.id === 'uncovered:c1')).toBe(true);
    const uncovered = validation.issues.find((issue) => issue.id === 'uncovered:c1');
    expect(uncovered.severity).toBe('info');
  });

  it('缺失默认分支且取值未覆盖时报错误', () => {
    const model = buildSampleModel();
    model.nodes.c1.defaultChildId = null;
    const validation = validateModel(model);
    const uncovered = validation.issues.find((issue) => issue.id === 'uncovered:c1');
    expect(uncovered.severity).toBe('error');
  });

  it('重复取值被识别为重复优先级并标记后置分支不可达', () => {
    const model = buildSampleModel();
    model.nodes.c2.branches.push({
      id: 'b23',
      label: '重复渠道',
      values: ['App'],
      childId: 'r4'
    });
    const validation = validateModel(model);
    const duplicate = validation.issues.find((issue) => issue.category === 'duplicate');
    expect(duplicate.branchId).toBe('b23');
    const unreachable = validation.issues.find((issue) => issue.id === 'unreachable-branch:c2:b23');
    expect(unreachable).toBeTruthy();
  });

  it('全部取值被覆盖时默认分支不可达', () => {
    const model = buildSampleModel();
    model.nodes.c3.branches.push({
      id: 'b34',
      label: '海外活动',
      values: ['海外'],
      childId: 'r1'
    });
    const validation = validateModel(model);
    expect(validation.issues.some((issue) => issue.id === 'unreachable-default:c3')).toBe(true);
  });

  it('孤立节点被识别为不可达', () => {
    const model = buildSampleModel();
    model.nodes.c2.defaultChildId = null;
    const validation = validateModel(model);
    expect(validation.issues.some((issue) => issue.id === 'orphan:c3')).toBe(true);
  });
});

describe('字段删除保护', () => {
  it('被条件节点引用的字段禁止删除并返回引用清单', () => {
    const model = buildSampleModel();
    const decision = canDeleteField(model, 'f1');
    expect(decision.ok).toBe(false);
    expect(decision.references.map((node) => node.id)).toEqual(['c1']);
  });

  it('未被引用的字段允许删除', () => {
    const model = buildSampleModel();
    expect(canDeleteField(model, 'f4').ok).toBe(true);
  });
});

describe('拓扑布局', () => {
  it('为全部节点生成坐标且边不缺失', () => {
    const model = buildSampleModel();
    const layout = computeLayout(model);
    expect(Object.keys(layout.positions).sort()).toEqual(Object.keys(model.nodes).sort());
    expect(layout.edges.length).toBeGreaterThan(6);
    expect(layout.bounds.width).toBeGreaterThan(0);
  });
});
