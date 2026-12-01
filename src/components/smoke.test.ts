// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import type { ReactiveElement } from 'lit';
import '../index';

const mount = (): ReactiveElement =>
  document.body.appendChild(document.createElement('assembly-editor')) as ReactiveElement;

describe('Lit 组件 DOM 冒烟测试', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('注册并渲染装配编辑器、画布节点与依赖边', async () => {
    const editor = mount();
    await editor.updateComplete;

    const canvas = editor.shadowRoot?.querySelector('assembly-canvas');
    expect(canvas).toBeTruthy();
    const svg = canvas?.shadowRoot?.querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svg?.querySelectorAll('g.node').length).toBe(6);
    expect(svg?.querySelectorAll('path.edge-path').length).toBe(6);

    const panel = editor.shadowRoot?.querySelector('side-panel');
    expect(panel?.shadowRoot?.textContent).toContain('顺序预览');
  });

  it('新增零件后画布节点数量增加', async () => {
    const editor = mount();
    await editor.updateComplete;

    const canvas = editor.shadowRoot?.querySelector('assembly-canvas') as HTMLElement;
    const before = canvas.shadowRoot?.querySelectorAll('g.node').length ?? 0;

    const addButton = editor.shadowRoot?.querySelectorAll('button')[0] as HTMLButtonElement;
    addButton.click();
    await editor.updateComplete;

    expect(canvas.shadowRoot?.querySelectorAll('g.node').length).toBe(before + 1);
  });

  it('示例数据能检测到工具冲突并在面板展示', async () => {
    const editor = mount();
    await editor.updateComplete;

    const panel = editor.shadowRoot?.querySelector('side-panel') as HTMLElement;
    expect(panel.shadowRoot?.textContent).toContain('气动螺丝刀');
    expect(panel.shadowRoot?.textContent).toContain('冲突');
  });
});
