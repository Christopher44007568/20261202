import { traceAll } from '../src/lib/trace.ts';
import { findOverlaps } from '../src/lib/conditions.ts';
import { createDefaultGraph } from '../src/lib/defaultGraph.ts';
import { DEFAULT_SAMPLES } from '../src/lib/samples.ts';
import { deleteRoleNode, findRoleReferences } from '../src/lib/graph.ts';

const graph = createDefaultGraph();
const samples = structuredClone(DEFAULT_SAMPLES);
const traces = traceAll(graph, samples);

let failures = 0;
const assert = (cond, msg) => { if (!cond) { failures++; console.error('FAIL:', msg); } else console.log('ok  :', msg); };

traces.forEach((t, i) => {
  assert(t.error === null, `样例#${i + 1} 无执行错误 (${t.error ?? 'ok'})`);
  assert(t.outcomeNodeId !== null, `样例#${i + 1} 到达结果节点`);
});

// #4 大额涉外(amount 20000, isForeign true): 金额判断->财务总监->通过 (大额优先, 不经过法务)
const t4 = traces[3];
assert(t4.pathNodeIds.join(',') === ['cond_amount','role_director','out_approved'].join(','), '#4 命中大额分支路径');
// #3 大额境内 12000 -> 部门经理 -> 是否涉外(false 默认) -> 通过
const t3 = traces[2];
assert(t3.pathNodeIds.includes('role_manager') && t3.outcomeNodeId === 'out_approved', '#3 经理审批后通过');
// #7 涉外小额 800 -> fallback 主管 -> 通过 (主管线无涉外判断)
const t7 = traces[6];
assert(t7.pathNodeIds[0] === 'cond_amount' && t7.pathNodeIds[1] === 'role_lead', '#7 小额走主管');
// #6 days 12 amount 0 -> 主管
assert(traces[5].pathNodeIds[1] === 'role_lead', '#6 零金额走主管');

// 无重叠
assert(findOverlaps(graph, samples).length === 0, '默认规则无分支重叠');

// 制造重叠: 给金额判断加一个永远与中额重叠的分支
const cond = graph.nodes.find(n => n.id === 'cond_amount');
cond.branches.push({ id: 'br_overlap', label: '重叠分支(>=1000)', conditions: [{ id: 'cx', field: 'amount', operator: 'gte', value: 1000 }], target: 'role_lead' });
// 放到最前验证优先级
cond.branches.splice(2, 0, cond.branches.splice(cond.branches.length - 1, 1)[0]);
const overlaps = findOverlaps(graph, samples);
assert(overlaps.length >= 1, '检测到分支重叠');
const midOverlap = overlaps.find(o => (o.branchAId === 'br_mid' || o.branchBId === 'br_mid') && (o.branchAId === 'br_overlap' || o.branchBId === 'br_overlap'));
assert(!!midOverlap, '重叠涉及中额与新分支');
console.log('  重叠样例序号:', JSON.stringify(midOverlap.sampleIndexes));
assert(midOverlap.sampleIndexes.includes(2) && midOverlap.sampleIndexes.includes(3), '重叠报告包含具体样例序号 #2 #3');

// 角色删除保护
const refs = findRoleReferences(graph, 'role_manager');
assert(refs.length === 1, '部门经理被 1 处引用');
let blocked = false;
try { deleteRoleNode(graph, 'role_manager'); } catch (e) { blocked = true; }
assert(blocked, '未重新分配时阻止删除角色');
const before = graph.nodes.length;
deleteRoleNode(graph, 'role_manager', 'role_lead');
assert(graph.nodes.length === before - 1, '重新分配后角色被删除');
const stillRef = graph.nodes.some(n => {
  if (n.type === 'condition') return n.branches.some(b => b.target === 'role_manager') || n.fallback === 'role_manager';
  return n.type === 'role' && n.next === 'role_manager';
});
assert(!stillRef, '删除后无悬空引用 role_manager');
const cond2 = graph.nodes.find(n => n.id === 'cond_amount');
assert(cond2.branches.find(b => b.id === 'br_mid').target === 'role_lead', '中额分支已改指向主管');

// 清空引用模式
const g2 = createDefaultGraph();
const refs2 = findRoleReferences(g2, 'role_director');
assert(refs2.length === 1, '财务总监被引用');
deleteRoleNode(g2, 'role_director', null);
const c = g2.nodes.find(n => n.id === 'cond_amount');
assert(c.branches.find(b => b.id === 'br_high').target === null, '清空模式下分支目标变为 null');

console.log(failures === 0 ? '\n全部通过' : `\n${failures} 项失败`);
process.exit(failures === 0 ? 0 : 1);
