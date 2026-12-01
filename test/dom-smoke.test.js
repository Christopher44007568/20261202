import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const jsdomCandidates = [
  '/tmp/ui-check/node_modules/jsdom',
  '/tmp/agenttrace-jsdom/node_modules/jsdom',
  '/tmp/qg-ui-test/node_modules/jsdom',
  'jsdom'
];

let JSDOM = null;
for (const candidate of jsdomCandidates) {
  try {
    ({ JSDOM } = require(candidate));
    break;
  } catch {
    // 尝试下一个候选路径
  }
}

const pageTest = JSDOM ? test : test.skip;

pageTest('页面级冒烟：Web Components 渲染样例、断点、规划高亮与删除即时失效', async () => {
  const dom = new JSDOM(readFileSync(join(root, 'index.html'), 'utf8'), {
    url: 'http://127.0.0.1:8124/',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  const errors = [];
  window.addEventListener('error', (event) => errors.push(event.message));

  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.customElements = window.customElements;
  globalThis.HTMLElement = window.HTMLElement;
  globalThis.SVGElement = window.SVGElement;
  globalThis.Event = window.Event;
  globalThis.CustomEvent = window.CustomEvent;
  globalThis.EventTarget = window.EventTarget;
  globalThis.Node = window.Node;
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

  await import('../src/app.js');
  await new Promise((resolve) => setTimeout(resolve, 250));

  const doc = window.document;
  assert.equal(typeof window.customElements.get('migration-app'), 'function');
  assert.equal(typeof window.customElements.get('graph-canvas'), 'function');
  assert.equal(typeof window.customElements.get('path-planner'), 'function');

  const svg = doc.querySelector('graph-canvas svg');
  assert.ok(svg, 'SVG 画布应存在');
  assert.equal(svg.querySelectorAll('[data-node-id]').length, 8, '应渲染 8 个版本节点');
  assert.equal(svg.querySelectorAll('[data-edge-id]').length, 13, '应渲染 13 条脚本边');

  // 默认规划 v1 → v30：精确断点面板与 SVG 红色断点标记
  const bpPanel = doc.querySelector('[data-breakpoint-panel]');
  assert.ok(bpPanel, '默认应显示不可达断点面板');
  assert.match(bpPanel.textContent, /v2\.1\.0/);
  assert.match(bpPanel.textContent, /v3\.0\.0/);
  assert.ok(svg.querySelector('[data-breakpoint-edge="v21->v30"]'), 'SVG 应绘制断点虚线');

  // 分析面板计数
  assert.equal(doc.querySelector('[data-missing-count]').textContent, '1');
  assert.equal(doc.querySelector('[data-fork-count]').textContent, '1');
  assert.equal(Number(doc.querySelector('[data-duplicate-group-count]').textContent), 6);

  // 补建断点脚本：打开模态框（预填 v21 → v30）并提交，断点立即接通
  doc.querySelector('[data-action="repair-missing"]').click();
  await new Promise((resolve) => setTimeout(resolve, 30));
  const modal = doc.querySelector('[data-modal-backdrop="script"]');
  assert.equal(modal.hidden, false, '补建应打开脚本模态框');
  assert.equal(modal.querySelector('[data-field="script-from"]').value, 'v21');
  assert.equal(modal.querySelector('[data-field="script-to"]').value, 'v30');
  modal.querySelector('[data-field="script-name"]').value = '005_migrate_v3.sql';
  modal.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(modal.hidden, true, '提交后模态框应关闭');
  assert.ok(doc.querySelector('[data-path-summary]'), '补建后应出现可达路径汇总');
  assert.equal(svg.querySelector('[data-breakpoint-edge]'), null, '断点标记应消失');
  assert.equal(svg.querySelectorAll('[data-edge-id]').length, 14, '补建后应有 14 条边');

  // 切换到分叉场景：2 条路径卡片；选择主路线 → SVG 中 2 条边、3 个节点高亮
  doc.querySelector('[data-scenario="fork"]').click();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(doc.querySelectorAll('[data-path-card]').length, 2);
  doc.querySelector('[data-path-card]').click();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(svg.querySelectorAll('.mg-edge-group.is-active').length, 2);
  assert.equal(svg.querySelectorAll('.mg-node.is-active').length, 3);

  // 通过检查器脚本列表删除 u03 → 边消失、失效横幅出现、当前路径只剩热修复
  const deleteButton = doc.querySelector('inspector-panel [data-action="delete-script"][data-edge-id="u03"]');
  assert.ok(deleteButton, '检查器应提供 u03 删除按钮');
  deleteButton.click();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(svg.querySelectorAll('[data-edge-id]').length, 13);
  const banner = doc.querySelector('[data-invalidation-banner]');
  assert.ok(banner, '删除后应显示失效横幅');
  assert.match(banner.textContent, /003_rename_username\.sql/);
  assert.equal(doc.querySelectorAll('[data-path-card]').length, 1);
  assert.match(doc.querySelector('[data-path-card]').dataset.key, /u03h>u04h/);

  assert.deepEqual(errors, [], `不应有未捕获错误：${errors.join(' | ')}`);
  window.close();
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.customElements;
  delete globalThis.HTMLElement;
});
