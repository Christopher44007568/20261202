import { buildSvgMarkup, NODE_W, NODE_H } from './canvas-view.js';

const SHELL = `
  <div class="mg-canvas-card">
    <div class="mg-canvas-head">
      <h2 class="mg-canvas-title">迁移状态图</h2>
      <span class="mg-canvas-hint">点击节点 / 脚本查看详情；拖拽节点调整位置；滚轮缩放；拖动空白平移</span>
      <div class="mg-canvas-tools">
        <button type="button" class="mg-zoom-btn" data-canvas-action="zoom-out" aria-label="缩小画布" title="缩小">−</button>
        <span class="mg-zoom-label" data-zoom-label>100%</span>
        <button type="button" class="mg-zoom-btn" data-canvas-action="zoom-in" aria-label="放大画布" title="放大">+</button>
        <button type="button" class="mg-zoom-btn" data-canvas-action="fit" aria-label="适应画布" title="适应画布">⤢</button>
      </div>
    </div>
    <div class="mg-stage" data-stage>
      <svg class="mg-svg" data-svg role="img" aria-label="数据版本迁移状态图：节点为版本，连线为升级或回滚脚本"></svg>
      <div class="mg-legend" aria-hidden="true">
        <div class="mg-legend-item"><span class="mg-legend-line"></span>升级脚本（允许升级）</div>
        <div class="mg-legend-item"><span class="mg-legend-line rollback"></span>回滚脚本（允许回滚）</div>
        <div class="mg-legend-item"><span class="mg-legend-line path"></span>当前规划路径</div>
        <div class="mg-legend-item"><span class="mg-legend-line break"></span>精确断点（缺失脚本）</div>
      </div>
      <div class="mg-zoom-hint">滚轮缩放 · 拖拽平移 · 节点可拖动</div>
    </div>
  </div>`;

export class GraphCanvas extends HTMLElement {
  constructor() {
    super();
    this._model = null;
    this._view = { k: 1, x: 0, y: 0 };
    this._overrides = new Map();
    this._layout = null;
    this._fitted = false;
    this._drag = null;
    this._pan = null;
    this._suppressClickUntil = 0;
  }

  set model(model) {
    this._model = model;
    model.subscribe(() => this.render());
    this.render();
  }

  get model() {
    return this._model;
  }

  connectedCallback() {
    if (!this._shellRendered) {
      this.innerHTML = SHELL;
      this._shellRendered = true;
      this._svg = this.querySelector('[data-svg]');
      this._stage = this.querySelector('[data-stage]');
      this._bindEvents();
      if (typeof ResizeObserver !== 'undefined' && this._stage) {
        this._resizeObserver = new ResizeObserver(() => {
          if (this._model && this._layout) this.fitView();
        });
        this._resizeObserver.observe(this._stage);
      }
    }
    this.render();
    if (!this._fitted) requestAnimationFrame(() => this.fitView());
  }

  _bindEvents() {
    this.addEventListener('click', (event) => this._onClick(event));
    this.addEventListener('pointerdown', (event) => this._onPointerDown(event));
    this.addEventListener('wheel', (event) => this._onWheel(event), { passive: false });
    window.addEventListener('pointermove', (event) => this._onPointerMove(event));
    window.addEventListener('pointerup', (event) => this._onPointerUp(event));
    window.addEventListener('pointercancel', () => {
      this._drag = null;
      this._pan = null;
      this._stage?.classList.remove('is-panning');
    });
  }

  render() {
    if (!this._model || !this._svg) return;
    const result = buildSvgMarkup({ model: this._model, view: this._view, overrides: this._overrides });
    this._layout = result.layout;
    this._svg.innerHTML = result.markup;
    const viewport = this._svg.querySelector('[data-viewport]');
    if (viewport) {
      viewport.setAttribute('transform', `translate(${this._view.x.toFixed(2)},${this._view.y.toFixed(2)}) scale(${this._view.k.toFixed(4)})`);
    }
    const label = this.querySelector('[data-zoom-label]');
    if (label) label.textContent = `${Math.round(this._view.k * 100)}%`;
  }

  _clientToSvg(clientX, clientY) {
    const point = this._svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const ctm = this._svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const transformed = point.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  }

  _svgToContent(svgPoint) {
    return {
      x: (svgPoint.x - this._view.x) / this._view.k,
      y: (svgPoint.y - this._view.y) / this._view.k
    };
  }

  fitView() {
    if (!this._layout || !this._stage) return;
    const stageW = this._stage.clientWidth || 800;
    const stageH = this._stage.clientHeight || 600;
    const k = Math.min(1.15, Math.max(0.2, Math.min((stageW - 48) / this._layout.width, (stageH - 48) / this._layout.height)));
    this._view = {
      k,
      x: (stageW - this._layout.width * k) / 2,
      y: (stageH - this._layout.height * k) / 2
    };
    this._fitted = true;
    this.render();
  }

  zoomBy(factor, centerClient) {
    const rect = this._stage.getBoundingClientRect();
    const center = centerClient
      ? this._clientToSvg(centerClient.x, centerClient.y)
      : { x: rect.width / 2, y: rect.height / 2 };
    const content = this._svgToContent(center);
    const k = Math.min(3, Math.max(0.25, this._view.k * factor));
    this._view.k = k;
    this._view.x = center.x - content.x * k;
    this._view.y = center.y - content.y * k;
    this.render();
  }

  _onWheel(event) {
    if (!event.target.closest('.mg-stage')) return;
    event.preventDefault();
    this.zoomBy(event.deltaY < 0 ? 1.12 : 1 / 1.12, { x: event.clientX, y: event.clientY });
  }

  _onClick(event) {
    if (Date.now() < this._suppressClickUntil) return;
    const actionEl = event.target.closest('[data-canvas-action]');
    if (actionEl) {
      const action = actionEl.dataset.canvasAction;
      if (action === 'zoom-in') this.zoomBy(1.2);
      if (action === 'zoom-out') this.zoomBy(1 / 1.2);
      if (action === 'fit') this.fitView();
      return;
    }
    const nodeEl = event.target.closest('[data-node-id]');
    if (nodeEl) {
      this._model?.select({ kind: 'node', id: nodeEl.dataset.nodeId });
      return;
    }
    const edgeEl = event.target.closest('[data-edge-id]');
    if (edgeEl) {
      this._model?.select({ kind: 'edge', id: edgeEl.dataset.edgeId });
      return;
    }
    if (event.target.closest('[data-stage]') || event.target === this._svg) {
      this._model?.select(null);
    }
  }

  _onPointerDown(event) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const nodeEl = event.target.closest?.('[data-node-id]');
    if (nodeEl) {
      const id = nodeEl.dataset.nodeId;
      const pos = this._effectiveNodePos(id);
      const svgPoint = this._clientToSvg(event.clientX, event.clientY);
      const content = this._svgToContent(svgPoint);
      const center = { x: pos.x + NODE_W / 2, y: pos.y + NODE_H / 2 };
      this._drag = { id, pointerId: event.pointerId, offsetX: center.x - content.x, offsetY: center.y - content.y, moved: false };
      return;
    }
    if (event.target.closest('[data-canvas-action]')) return;
    const svgPoint = this._clientToSvg(event.clientX, event.clientY);
    this._pan = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      viewX: this._view.x,
      viewY: this._view.y,
      moved: false,
      svgPoint
    };
    this._stage?.classList.add('is-panning');
  }

  _effectiveNodePos(id) {
    const override = this._overrides.get(id);
    if (override) return { x: override.cx - NODE_W / 2, y: override.cy - NODE_H / 2 };
    return this._layout?.positions[id] || { x: 0, y: 0 };
  }

  _onPointerMove(event) {
    if (this._drag) {
      const svgPoint = this._clientToSvg(event.clientX, event.clientY);
      const content = this._svgToContent(svgPoint);
      const next = { cx: content.x + this._drag.offsetX, cy: content.y + this._drag.offsetY };
      const current = this._overrides.get(this._drag.id);
      if (!current || Math.abs(current.cx - next.cx) > 1 || Math.abs(current.cy - next.cy) > 1) {
        this._drag.moved = true;
        this._overrides.set(this._drag.id, next);
        this.render();
      }
      return;
    }
    if (this._pan) {
      const dx = event.clientX - this._pan.startX;
      const dy = event.clientY - this._pan.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) this._pan.moved = true;
      this._view.x = this._pan.viewX + dx;
      this._view.y = this._pan.viewY + dy;
      const viewport = this._svg?.querySelector('[data-viewport]');
      if (viewport) viewport.setAttribute('transform', `translate(${this._view.x.toFixed(2)},${this._view.y.toFixed(2)}) scale(${this._view.k.toFixed(4)})`);
    }
  }

  _onPointerUp() {
    if (this._drag?.moved) this._suppressClickUntil = Date.now() + 250;
    this._drag = null;
    this._pan = null;
    this._stage?.classList.remove('is-panning');
  }
}

customElements.define('graph-canvas', GraphCanvas);
