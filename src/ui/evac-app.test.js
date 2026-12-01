// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import '../evac-app.js';

describe('<evac-app>', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.body.innerHTML = '<evac-app></evac-app>';
  });

  function app() {
    return document.querySelector('evac-app');
  }

  it('启动时载入示例数据并渲染 SVG 节点与路径', async () => {
    const el = app();
    await el.updateComplete;
    expect(el.graph.nodes.length).toBeGreaterThan(5);
    const svgNodes = el.shadowRoot.querySelectorAll('graph-canvas');
    expect(svgNodes.length).toBe(1);
    await svgNodes[0].updateComplete;
    const shapes = svgNodes[0].shadowRoot.querySelectorAll('.node');
    const edges = svgNodes[0].shadowRoot.querySelectorAll('[data-edge-id]');
    expect(shapes.length).toBe(el.graph.nodes.length);
    expect(edges.length).toBe(el.graph.edges.length);
  });

  it('规划后按状态区分显示：合法 / 容量不足 / 不可达', async () => {
    const el = app();
    await el.updateComplete;
    const cases = [
      ['R101', 'ok', 'ok'],
      ['R102', 'capacity_insufficient', 'warn'],
      ['R202', 'unreachable', 'danger'],
    ];
    for (const [sourceId, expected, visualClass] of cases) {
      el.planner = { sourceId, result: null, resultVersion: 0 };
      el._runPlan();
      await el.updateComplete;
      expect(el.planner.result.status).toBe(expected);
      const panel = el.shadowRoot.querySelector('planner-panel');
      await panel.updateComplete;
      const banner = panel.shadowRoot.querySelector('.status');
      expect([...banner.classList]).toContain(visualClass);
    }
  });

  it('修改单向方向后旧规划结果过期，重新规划得到不可达', async () => {
    const el = app();
    await el.updateComplete;
    el.planner = { sourceId: 'R201', result: null, resultVersion: 0 };
    el._runPlan();
    await el.updateComplete;
    expect(el.planner.result.status).toBe('ok');
    const versionBefore = el.graph.version;

    // 把 C2->R201 方向的连接改为只允许 R201 外侧反向，模拟单向方向编辑
    const edge = el.graph.edges.find((item) => item.id === 'e5');
    el._updateEdge(new CustomEvent('x', { detail: { edgeId: edge.id, patch: { directed: true, from: 'C2', to: 'R201' } } }));
    await el.updateComplete;

    expect(el.graph.version).toBe(versionBefore + 1);
    expect(el._planStale).toBe(true);

    // 重新规划：R201 出边已被单向限制切断
    el._runPlan();
    await el.updateComplete;
    expect(el.planner.result.status).toBe('unreachable');
    expect(el._planStale).toBe(false);
  });

  it('状态自动写入 localStorage，刷新后仍保留', async () => {
    const el = app();
    await el.updateComplete;
    el.planner = { sourceId: 'R101', result: null, resultVersion: 0 };
    el._runPlan();
    el._persist();
    await new Promise((resolve) => setTimeout(resolve, 360));
    const saved = JSON.parse(window.localStorage.getItem('evacuation-editor:state:v1'));
    expect(saved.planner.result.status).toBe('ok');
    expect(saved.graph.nodes.length).toBe(el.graph.nodes.length);
  });
});
