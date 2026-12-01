import test from 'node:test';
import assert from 'node:assert/strict';
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js';
import { render } from '@lit-labs/ssr';
import { html } from 'lit';
import '../src/components/app-shell.js';

/**
 * SSR 冒烟测试：确保整个组件树（画布 + 四个面板）可无异常渲染，
 * 且关键文案与示例场站、边均出现在输出中。
 */
test('app-shell 在 SSR 下完整渲染示例网络', () => {
  const output = collectResultSync(render(html`<app-shell></app-shell>`));

  assert.match(output, /运输路径容量视图/);
  assert.match(output, /路径查询/);
  assert.match(output, /限制条件/);
  assert.match(output, /起始场站 S/);
  assert.match(output, /目的场站 T/);
  assert.match(output, /e-sa|edge-id/);
  assert.match(output, /viewBox="0 0 1040 600"/);
});

test('SSR 输出包含全部示例边与箭头标记', () => {
  const output = collectResultSync(render(html`<app-shell></app-shell>`));
  for (const edgeId of [
    'e-sa',
    'e-sb',
    'e-ac',
    'e-ae',
    'e-bc',
    'e-bd',
    'e-cd',
    'e-dc',
    'e-de',
    'e-ce',
    'e-et',
  ]) {
    assert.ok(output.includes(edgeId), `输出中应包含边 ${edgeId}`);
  }
  for (const marker of ['arrow-default', 'arrow-disabled', 'arrow-path', 'arrow-cut']) {
    assert.ok(output.includes(marker), `输出中应包含箭头标记 ${marker}`);
  }
});
