import { afterEach, describe, expect, it } from 'vitest';
import '../src/app/planner-app';

async function nextFrame(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('PlannerApp 交互', () => {
  it('修改测序仪数量后立即更新关键路径', async () => {
    document.body.innerHTML = '<lab-planner></lab-planner>';
    const app = document.querySelector('lab-planner');
    if (!app) throw new Error('planner did not mount');
    await customElements.whenDefined('lab-planner');
    await nextFrame();

    const pathCodes = () =>
      [...app.querySelectorAll('.path-code')].map((element) => (element.textContent ?? '').trim());
    expect(pathCodes()).toEqual(['S-01', 'S-03', 'S-05', 'S-07', 'S-08']);

    const increaseSequencer = app.querySelector<HTMLButtonElement>(
      'button[aria-label="增加 高通量测序仪"]',
    );
    expect(increaseSequencer).not.toBeNull();
    increaseSequencer?.click();
    await nextFrame();
    await nextFrame();

    expect(pathCodes()).toEqual(['S-01', 'S-02', 'S-04', 'S-06', 'S-08']);
    expect(app.querySelector('.canvas-footer')?.textContent).toContain('重新计算关键路径');
  });

  it('取消根步骤后画布仍保留全部节点', async () => {
    document.body.innerHTML = '<lab-planner></lab-planner>';
    const app = document.querySelector('lab-planner');
    if (!app) throw new Error('planner did not mount');
    await customElements.whenDefined('lab-planner');
    await nextFrame();

    const cancelButton = app.querySelector<HTMLButtonElement>('.cancel-button');
    expect(cancelButton).not.toBeNull();
    cancelButton?.click();
    await nextFrame();
    await nextFrame();

    expect(app.querySelectorAll('.step-node')).toHaveLength(8);
    expect(app.querySelector('.cancel-notice')?.textContent).toContain('节点已保留');
    expect(app.querySelectorAll('.successor-row')).toHaveLength(2);
    expect([...app.querySelectorAll('.path-code')].map((element) => element.textContent?.trim())).not.toContain(
      'S-01',
    );
  });
});
