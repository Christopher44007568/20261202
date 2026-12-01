import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom, flushUpdates } from './dom-setup.js';

installDom();

const { STORAGE_KEY } = await import('../src/storage.js');
await import('../src/components/app-shell.js');

/**
 * @returns {Promise<import('lit').LitElement & Record<string, unknown>>}
 */
async function mountApp() {
  window.localStorage.removeItem(STORAGE_KEY);
  document.body.innerHTML = '<app-shell></app-shell>';
  const app = document.querySelector('app-shell');
  await flushUpdates(8);
  return app;
}

test('初始渲染：展示示例网络、最大流 26 与最小割边', async () => {
  const app = await mountApp();
  const resultPanel = app.shadowRoot.querySelector('result-panel');
  const resultText = resultPanel.shadowRoot.textContent;

  assert.match(resultText, /最大可用容量/);
  assert.match(resultText, /26/);
  assert.match(resultText, /最小割边/);

  const edgePanel = app.shadowRoot.querySelector('edge-list-panel');
  assert.match(edgePanel.shadowRoot.textContent, /起始场站 S → 场站 A/);

  const canvas = app.shadowRoot.querySelector('graph-canvas');
  assert.ok(canvas.shadowRoot.querySelector('svg') !== null);
  assert.equal(canvas.shadowRoot.querySelectorAll('.edge-line').length, 11);
  assert.equal(canvas.shadowRoot.querySelectorAll('.node-circle').length, 7);
});

test('关闭一条边后替代路径与瓶颈立即刷新，并写入 localStorage', async () => {
  const app = await mountApp();
  const edgePanel = app.shadowRoot.querySelector('edge-list-panel');

  // 关闭列表中第一条边（S->A，id=e-sa）。
  edgePanel.shadowRoot.querySelector('.edge-row .toggle').click();
  await flushUpdates(8);

  const resultText = app.shadowRoot
    .querySelector('result-panel')
    .shadowRoot.textContent;
  assert.match(resultText, /11/, '关闭 S->A 后最大流下降为 11');
  assert.match(
    edgePanel.shadowRoot.textContent,
    /已关闭/,
    '边列表出现已关闭状态',
  );

  const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
  const closedEdge = saved.edges.find((edge) => edge.id === 'e-sa');
  assert.equal(closedEdge.closed, true, '关闭状态已持久化');

  const canvas = app.shadowRoot.querySelector('graph-canvas');
  assert.ok(
    canvas.shadowRoot.querySelector('.edge-line.closed') !== null,
    '画布上对应边显示为关闭样式',
  );
});

test('切断源点全部出边后展示不可达结果与阻断原因', async () => {
  const app = await mountApp();
  app.updateState((draft) => {
    for (const edge of draft.edges) {
      if (edge.from === 's') edge.closed = true;
    }
  });
  await flushUpdates(8);

  const resultPanel = app.shadowRoot.querySelector('result-panel');
  const text = resultPanel.shadowRoot.textContent;
  assert.match(text, /不可达/);
  assert.match(text, /阻断中的边/);
  assert.match(text, /已被手动关闭/);

  const flow = app.analysis.flowResult;
  assert.equal(flow.reachable, false);
  assert.equal(flow.maxFlow, 0);
});

test('排除限制条件后相关边失效，取消后容量恢复', async () => {
  const app = await mountApp();
  const constraintPanel = app.shadowRoot.querySelector('constraint-panel');
  const checkboxes = constraintPanel.shadowRoot.querySelectorAll(
    'input[type="checkbox"]',
  );

  // 第一个限制条件为“限高 3.8m”，仅 e-sa 携带。
  checkboxes[0].click();
  await flushUpdates(8);

  assert.equal(app.analysis.flowResult.maxFlow, 11);
  const edgePanel = app.shadowRoot.querySelector('edge-list-panel');
  assert.match(edgePanel.shadowRoot.textContent, /因限制条件被排除而失效/);

  checkboxes[0].click();
  await flushUpdates(8);
  assert.equal(app.analysis.flowResult.maxFlow, 26);
});

test('点击路径结果后在画布上高亮对应边', async () => {
  const app = await mountApp();
  const resultPanel = app.shadowRoot.querySelector('result-panel');
  const firstPath = resultPanel.shadowRoot.querySelector('.path');
  assert.ok(firstPath);
  firstPath.click();
  await flushUpdates(8);

  const canvas = app.shadowRoot.querySelector('graph-canvas');
  const highlighted = canvas.shadowRoot.querySelectorAll('.edge-line.on-path');
  assert.ok(highlighted.length >= 3, '高亮路径至少包含 3 条边');

  const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
  assert.ok(saved.selectedPathKey.includes('e-sa'));
});

test('恢复示例数据会清除本地修改', async () => {
  const app = await mountApp();
  app.updateState((draft) => {
    draft.edges[0].closed = true;
  });
  await flushUpdates(8);
  assert.ok(JSON.parse(window.localStorage.getItem(STORAGE_KEY)).edges[0].closed);

  const resetButton = app.shadowRoot
    .querySelector('query-panel')
    .shadowRoot.querySelector('button.danger');
  resetButton.click();
  await flushUpdates(8);

  const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
  assert.equal(saved.edges.every((edge) => edge.closed === false), true);
  assert.equal(app.analysis.flowResult.maxFlow, 26);
});

test('拖拽场站更新坐标并持久化，路径分析结果保持不变', async () => {
  const app = await mountApp();
  const canvas = app.shadowRoot.querySelector('graph-canvas');
  const station = app.state.stations[0];
  const original = { ...station.pos };

  canvas.dispatchEvent(
    new window.CustomEvent('node-move', {
      detail: { stationId: station.id, pos: { x: 150, y: 250 } },
      bubbles: true,
      composed: true,
    }),
  );
  await flushUpdates(4);

  assert.deepEqual(app.state.stations[0].pos, { x: 150, y: 250 });
  assert.notDeepEqual(app.state.stations[0].pos, original);

  const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
  assert.deepEqual(
    saved.stations.find((item) => item.id === station.id).pos,
    { x: 150, y: 250 },
  );
  assert.equal(app.analysis.flowResult.maxFlow, 26, '移动节点不影响容量计算');
});

test('边编辑器：新增有向边后参与分析并持久化', async () => {
  const app = await mountApp();
  const editor = app.shadowRoot.querySelector('edge-editor-panel');
  const edgeCountBefore = app.state.edges.length;

  // 直接派发编辑器事件，模拟表单提交。
  editor.dispatchEvent(
    new window.CustomEvent('edge-editor', {
      detail: {
        type: 'add',
        edge: {
          from: 'b',
          to: 't',
          capacity: 4,
          distance: 88,
          constraintId: null,
        },
      },
      bubbles: true,
      composed: true,
    }),
  );
  await flushUpdates(4);

  assert.equal(app.state.edges.length, edgeCountBefore + 1);
  const added = app.state.edges[app.state.edges.length - 1];
  assert.ok(added.id.startsWith('e-'));
  assert.equal(added.capacity, 4);

  const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
  assert.equal(saved.edges.length, edgeCountBefore + 1);
});

test('边编辑器：非法输入给出错误提示且不修改数据', async () => {
  const app = await mountApp();
  const editor = app.shadowRoot.querySelector('edge-editor-panel');
  const edgeCountBefore = app.state.edges.length;

  editor.dispatchEvent(
    new window.CustomEvent('edge-editor', {
      detail: { type: 'error', message: '容量必须为正数' },
      bubbles: true,
      composed: true,
    }),
  );
  await flushUpdates(2);
  assert.equal(app.state.edges.length, edgeCountBefore);
  assert.match(app.shadowRoot.textContent, /容量必须为正数/);
});

test('场站与条件管理：新增场站、新增并删除限制条件', async () => {
  const app = await mountApp();
  const manager = app.shadowRoot.querySelector('station-editor-panel');
  const stationCountBefore = app.state.stations.length;

  manager.dispatchEvent(
    new window.CustomEvent('station-editor', {
      detail: { type: 'add-station', name: '场站 F' },
      bubbles: true,
      composed: true,
    }),
  );
  await flushUpdates(4);
  assert.equal(app.state.stations.length, stationCountBefore + 1);
  assert.equal(app.state.stations.at(-1).name, '场站 F');

  manager.dispatchEvent(
    new window.CustomEvent('station-editor', {
      detail: {
        type: 'add-constraint',
        constraint: { name: '限速 40km/h', desc: '城区路段限速' },
      },
      bubbles: true,
      composed: true,
    }),
  );
  await flushUpdates(4);
  const newConstraint = app.state.constraints.at(-1);
  assert.equal(newConstraint.name, '限速 40km/h');

  // 给一条边挂上该条件后删除，引用应被解除而非报错。
  app.updateState((draft) => {
    draft.edges[0].constraintId = newConstraint.id;
  });
  await flushUpdates(2);

  manager.dispatchEvent(
    new window.CustomEvent('station-editor', {
      detail: { type: 'delete-constraint', constraintId: newConstraint.id },
      bubbles: true,
      composed: true,
    }),
  );
  await flushUpdates(4);

  assert.ok(!app.state.constraints.some((item) => item.id === newConstraint.id));
  assert.equal(app.state.edges[0].constraintId, null);

  const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
  assert.equal(saved.stations.length, stationCountBefore + 1);
});

test('删除选中边后最小割与最大流立即重算', async () => {
  const app = await mountApp();
  assert.equal(app.analysis.flowResult.maxFlow, 26);

  const editor = app.shadowRoot.querySelector('edge-editor-panel');
  editor.dispatchEvent(
    new window.CustomEvent('edge-editor', {
      detail: { type: 'delete', edgeId: 'e-sa' },
      bubbles: true,
      composed: true,
    }),
  );
  await flushUpdates(4);

  assert.equal(app.analysis.flowResult.maxFlow, 11);
  assert.ok(!app.state.edges.some((edge) => edge.id === 'e-sa'));
});
