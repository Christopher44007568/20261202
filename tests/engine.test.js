import test from 'node:test';
import assert from 'node:assert/strict';

import { analyze } from '../src/analysis.js';
import {
  NODE_STATUS,
  addEdge,
  addMaterialVersion,
  addNode,
  attachBasis,
  createDocument,
  rebaseBasis,
  setActiveMaterialVersion,
} from '../src/engine.js';
import { buildReportData, exportMarkdown } from '../src/report.js';
import { buildSampleDocument } from '../src/sample-data.js';

function riskChain(doc, options = {}) {
  const material = addNode(doc, { id: 'm', type: 'material', title: '材料' });
  const v1 = addMaterialVersion(doc, 'm', { content: 'v1' }, material);
  const processNode = addNode(doc, { id: 'p', type: 'process', title: '处理' });
  const assertion = addNode(doc, { id: 'a', type: 'assertion', title: '断言' });
  const conclusion = addNode(doc, { id: 'c', type: 'conclusion', title: '结论' });
  addEdge(doc, { source: 'm', target: 'p', relation: 'supports' });
  addEdge(doc, { source: 'p', target: 'a', relation: 'supports' });
  addEdge(doc, { source: 'a', target: 'c', relation: 'supports' });
  attachBasis(doc, 'a', 'm', v1.id);
  return { material, v1, conclusion, assertion };
}

test('纯支持路径下结论显示为有支持依据', () => {
  const doc = createDocument();
  const { conclusion } = riskChain(doc);
  const result = analyze(doc);
  assert.equal(result.statuses[conclusion.id].status, NODE_STATUS.SUPPORTED);
});

test('同时存在支持与反驳路径时结论必须是争议状态，不能折叠为单一状态', () => {
  const doc = createDocument();
  const { conclusion } = riskChain(doc);
  const counterMaterial = addNode(doc, { id: 'm2', type: 'material', title: '反证材料' });
  addMaterialVersion(doc, 'm2', { content: '反证' }, counterMaterial);
  const counter = addNode(doc, { id: 'a2', type: 'assertion', title: '反驳断言' });
  addEdge(doc, { source: 'm2', target: 'a2', relation: 'supports' });
  addEdge(doc, { source: 'a2', target: 'c', relation: 'refutes' });

  const result = analyze(doc);
  assert.equal(result.statuses[conclusion.id].status, NODE_STATUS.CONTESTED);
  const paths = result.statuses[conclusion.id].currentPaths;
  assert.ok(paths.some((path) => path.relation === 'supports'));
  assert.ok(paths.some((path) => path.relation === 'refutes'));
});

test('修改材料版本后登记旧版本的断言和结论变为过期，复核后恢复', () => {
  const doc = createDocument();
  const { material, conclusion, assertion } = riskChain(doc);
  const v2 = addMaterialVersion(doc, 'm', { content: 'v2' }, material);

  const affected = setActiveMaterialVersion(doc, 'm', v2.id);
  assert.deepEqual(affected, [assertion.id]);
  let result = analyze(doc);
  assert.equal(result.statuses[assertion.id].status, NODE_STATUS.STALE);
  assert.equal(result.statuses[conclusion.id].status, NODE_STATUS.STALE);

  assert.equal(rebaseBasis(doc, assertion.id, 'm'), true);
  result = analyze(doc);
  assert.equal(result.statuses[conclusion.id].status, NODE_STATUS.SUPPORTED);
});

test('反驳次数为奇数时整条路径极性为反驳，偶数时为支持', () => {
  const doc = createDocument();
  const material = addNode(doc, { id: 'm', type: 'material', title: '材料' });
  addMaterialVersion(doc, 'm', { content: 'x' }, material);
  addNode(doc, { id: 'a', type: 'assertion', title: 'a' });
  addNode(doc, { id: 'c', type: 'conclusion', title: 'c' });
  addEdge(doc, { source: 'm', target: 'a', relation: 'refutes' });
  addEdge(doc, { source: 'a', target: 'c', relation: 'refutes' });
  const result = analyze(doc);
  const path = result.statuses['c'].currentPaths[0];
  assert.equal(path.relation, 'supports');
  assert.equal(path.refuteCount, 2);
});

test('报告列出每条结论的全部来源路径且保留争议标记', () => {
  const doc = buildSampleDocument();
  const report = buildReportData(doc);
  const target = report.conclusions.find((item) => item.conclusionId === 'concl_risk');
  assert.ok(target);
  assert.ok(target.sourcePaths.length >= 3);
  assert.ok(target.sourcePaths.some((path) => path.relation === 'supports'));
  assert.ok(target.sourcePaths.some((path) => path.relation === 'refutes'));
  const markdown = exportMarkdown(doc);
  assert.match(markdown, /不能按单一状态处理/);
  assert.match(markdown, /全部来源路径/);
});

test('示例文档可检测环路', () => {
  const doc = buildSampleDocument();
  addEdge(doc, {
    source: 'concl_risk', target: 'mat_log', relation: 'supports',
  });
  const result = analyze(doc);
  assert.equal(result.cycles.length, 1);
});

test('没有来源路径的结论显示为缺少溯源路径', () => {
  const doc = createDocument();
  const orphan = addNode(doc, { id: 'orphan', type: 'conclusion', title: '孤立结论' });
  const result = analyze(doc);
  assert.equal(result.statuses[orphan.id].status, NODE_STATUS.UNCONNECTED);
});
