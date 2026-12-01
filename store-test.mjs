import { get } from 'svelte/store';
import { baseData, filters, ui, view, actions } from './src/lib/graphStore.js';

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); };

// 初始
assert(get(view).papers.length === 13, '初始 13 节点');
assert(get(view).edges.length === 12, '初始 12 边');

// 隐藏筛选不删数据
actions.toggleHideOrphans();
assert(get(view).papers.length === 11, '隐藏孤立后 11 节点');
assert(get(baseData).papers.length === 13, '底层数据仍 13 节点');

// 展开+选择状态在筛选恢复后保留
actions.toggleExpand('p1');
actions.select('p1');
actions.toggleTopic('t-vis'); // 隐藏可视化主题
assert(!get(view).papers.some(p => p.topicId === 't-vis'), 't-vis 被隐藏');
assert(get(ui).expanded.has('p1') && get(ui).selectedId === 'p1', '展开/选择状态保留');
actions.toggleTopic('t-vis'); // 恢复
assert(get(view).papers.some(p => p.id === 'p9'), '恢复后 p9 可见');
assert(get(ui).expanded.has('p1'), '恢复后展开状态仍有效');

// 隐藏无来源边
actions.toggleHideUnsourced();
assert(get(view).edges.every(e => e.sourced), '无来源边已隐藏');
assert(get(baseData).edges.length === 12, '底层边仍 12 条');
actions.toggleHideUnsourced();
actions.toggleHideOrphans();

// 方向筛选（相对选中节点 p1）
actions.setDirection('out');
assert(get(view).edges.every(e => e.from === 'p1'), '仅出边');
actions.setDirection('in');
assert(get(view).edges.every(e => e.to === 'p1'), '仅入边');
actions.setDirection('both');

// 合并重复文献 p1+p3 -> p1
actions.toggleMergeSelect('p1');
actions.toggleMergeSelect('p3');
actions.mergeDuplicates('p1');
const d = get(baseData);
assert(d.papers.length === 12, '合并后 12 节点');
assert(!d.papers.some(p => p.id === 'p3'), 'p3 被并入');
assert(d.edges.every(e => e.from !== 'p3' && e.to !== 'p3'), '边已重定向');
assert(d.papers.find(p => p.id === 'p1').mergedFrom.includes('p3'), '记录 mergedFrom');
const keys = d.edges.map(e => `${e.from}->${e.to}`);
assert(new Set(keys).size === keys.length, '边无重复');
assert(get(ui).mergeSelection.size === 0, '合并集已清空');

// 移除孤立节点（真实修改本地数据）
const removed = actions.removeOrphans();
assert(removed === 2, `移除 2 个孤立节点（实际 ${removed}）`);
assert(get(baseData).papers.length === 10, '本地数据剩 10 节点');

// 重置
actions.resetData();
assert(get(baseData).papers.length === 13 && get(view).edges.length === 12, '重置恢复初始数据');
console.log('done');
