(function (root) {
  'use strict';
  const TDG = root.TDG;
  const util = TDG.util;
  const LAYOUT = TDG.layout;

  const CARD_W = LAYOUT.CARD_W;
  const CARD_H = LAYOUT.CARD_H;
  const CARD_HW = 86;
  const CARD_HH = 23;

  class TokenGraph extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._pos = null;
      this._sig = '';
      this._fitted = false;
      this._view = { k: 1, x: 0, y: 0 };
      this._drag = null;
      this._hoverId = null;
      this._edgeGeom = [];
    }

    connectedCallback() {
      const hues = TDG.store.state.data.categories;
      const legendItems = ['color', 'spacing', 'font', 'alias'].map((c) =>
        `<span class="leg-item"><span class="leg-dot" style="background:${hues[c].hue}"></span>${hues[c].label}</span>`).join('');
      this.shadowRoot.innerHTML = `
        <style>${STYLES}</style>
        <div class="graph-shell">
          <svg class="svg" id="svg" xmlns="http://www.w3.org/2000/svg" aria-label="设计令牌依赖关系图">
            <rect class="bg" x="0" y="0" width="100%" height="100%"></rect>
            <g class="viewport" id="viewport">
              <g class="edges-layer" id="edgesLayer"></g>
              <g class="nodes-layer" id="nodesLayer"></g>
            </g>
          </svg>
          <div class="toolbar" role="toolbar" aria-label="图视图控制">
            <button class="tool-btn" data-act="zoom-in" title="放大">
              <svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            </button>
            <button class="tool-btn" data-act="zoom-out" title="缩小">
              <svg width="16" height="16" viewBox="0 0 16 16"><path d="M3 8h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            </button>
            <button class="tool-btn tool-text" data-act="fit" title="适配全部节点">适配</button>
            <button class="tool-btn tool-text" data-act="relayout" title="重新运行布局">重排</button>
            <span class="zoom-tag" id="zoomTag">100%</span>
          </div>
          <div class="legend">
            <div class="legend-row">${legendItems}</div>
            <div class="legend-row legend-lines">
              <span class="leg-item"><svg width="26" height="8"><line x1="0" y1="4" x2="20" y2="4" stroke="#b6c2d2" stroke-width="1.6"/><path d="M20 1l5 3-5 3z" fill="#94a3b8"/></svg>引用</span>
              <span class="leg-item"><svg width="26" height="8"><line x1="0" y1="4" x2="20" y2="4" stroke="#dc2626" stroke-width="1.8"/><path d="M20 1l5 3-5 3z" fill="#dc2626"/></svg>循环</span>
              <span class="leg-item"><svg width="26" height="8"><line x1="0" y1="4" x2="20" y2="4" stroke="#ef4444" stroke-width="1.8" stroke-dasharray="5 4"/><path d="M20 1l5 3-5 3z" fill="#ef4444"/></svg>断链</span>
            </div>
            <div class="legend-row legend-marks">
              <span class="leg-item"><span class="mark-unused"></span>未使用</span>
              <span class="leg-item"><span class="mark-conflict"></span>当前主题冲突</span>
            </div>
          </div>
          <div class="hint">滚轮缩放 · 空白拖拽平移 · 拖动节点 · 单击选中 · 双击重命名</div>
        </div>`;

      this._svg = this.shadowRoot.querySelector('#svg');
      this._viewport = this.shadowRoot.querySelector('#viewport');
      this._edgesLayer = this.shadowRoot.querySelector('#edgesLayer');
      this._nodesLayer = this.shadowRoot.querySelector('#nodesLayer');
      this._zoomTag = this.shadowRoot.querySelector('#zoomTag');

      this._svg.addEventListener('pointerdown', (e) => this._onPointerDown(e));
      this._svg.addEventListener('pointerover', (e) => this._onPointerOver(e));
      this._svg.addEventListener('pointerout', (e) => this._onPointerOut(e));
      this._svg.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
      this.shadowRoot.querySelector('.toolbar').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act]');
        if (btn) this._onTool(btn.dataset.act);
      });
      window.addEventListener('pointermove', (e) => this._onPointerMove(e));
      window.addEventListener('pointerup', (e) => this._onPointerUp(e));
      document.addEventListener('tdg:center', (e) => this.centerNode(e.detail && e.detail.id));

      this._ro = new ResizeObserver(() => {
        if (!this._fitted && this._svg.clientWidth > 0) this._fit();
      });
      this._ro.observe(this._svg);

      TDG.store.subscribe((event) => this._onStore(event));
      this._render();
      requestAnimationFrame(() => { if (!this._fitted) this._fit(); });
    }

    _onStore(event) {
      if (event && event.kind === 'rename' && event.rename && this._pos) {
        const { oldId, newId } = event.rename;
        const p = this._pos.get(oldId);
        if (p) { this._pos.set(newId, { x: p.x, y: p.y }); this._pos.delete(oldId); }
      }
      if (event && event.kind === 'reset') {
        this._pos = null; this._sig = ''; this._fitted = false;
      }
      this._render();
    }

    _render() {
      const store = TDG.store;
      const an = store.getAnalysis();
      const themeId = store.state.themeId;
      const resMap = store.getResolutions(themeId);
      const selectedId = store.state.selectedId;
      const graph = an.graph;
      const nodeList = Array.from(graph.nodes.values());
      const edges = graph.edges;

      const sig = nodeList.map((n) => n.id).sort().join('\u0001') + '||' + edges.map((e) => e.key).sort().join('\u0001');
      if (this._sig !== sig) {
        this._pos = LAYOUT.compute(nodeList, edges, this._pos);
        this._sig = sig;
      }

      const activeConflict = new Set();
      const crossConflict = new Set();
      for (const c of an.conflicts) {
        crossConflict.add(c.tokenId);
        for (const item of c.items) {
          if (item.themeId === themeId) activeConflict.add(c.tokenId);
        }
      }
      this._activeConflict = activeConflict;
      this._crossConflict = crossConflict;
      this._edgeMap = new Map(edges.map((e) => [e.key, e]));

      this._edgesLayer.innerHTML = this._buildEdges(edges, an);
      this._nodesLayer.innerHTML = this._buildNodes(nodeList, an, resMap, selectedId, activeConflict, crossConflict);
      this._applyView();
      this._applyHover();
    }

    _edgeGeometry(e) {
      const pa = this._pos.get(e.from);
      const pb = this._pos.get(e.to);
      if (!pa || !pb) return null;
      const start = LAYOUT.rectEdgePoint(pa.x, pa.y, pb.x, pb.y, CARD_HW, CARD_HH);
      const tip = LAYOUT.rectEdgePoint(pb.x, pb.y, pa.x, pa.y, CARD_HW, CARD_HH);
      let dx = pb.x - pa.x;
      let dy = pb.y - pa.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const ux = dx / d;
      const uy = dy / d;
      const lineEnd = { x: tip.x - ux * 8, y: tip.y - uy * 8 };
      const base = { x: tip.x - ux * 10, y: tip.y - uy * 10 };
      const px = -uy * 4.6;
      const py = ux * 4.6;
      return {
        lineD: 'M' + start.x.toFixed(1) + ' ' + start.y.toFixed(1) + ' L' + lineEnd.x.toFixed(1) + ' ' + lineEnd.y.toFixed(1),
        arrowD: 'M' + tip.x.toFixed(1) + ' ' + tip.y.toFixed(1) +
          ' L' + (base.x + px).toFixed(1) + ' ' + (base.y + py).toFixed(1) +
          ' L' + (base.x - px).toFixed(1) + ' ' + (base.y - py).toFixed(1) + ' Z'
      };
    }

    _edgeClass(e, an) {
      if (an.cycleInfo.cycleEdgeKeys.has(e.key)) return 'cycle';
      const target = an.graph.nodes.get(e.to);
      if (target && target.missing) return 'broken';
      return '';
    }

    _edgeColor(cls) {
      return cls === 'cycle' ? '#dc2626' : cls === 'broken' ? '#ef4444' : '#94a3b8';
    }

    _buildEdges(edges, an) {
      return edges.map((e) => {
        const geom = this._edgeGeometry(e);
        if (!geom) return '';
        const cls = this._edgeClass(e, an);
        const color = this._edgeColor(cls);
        return `<g class="edge-group ${cls}" data-edge-key="${util.escapeHtml(e.key)}">
          <path class="edge-line ${cls}" d="${geom.lineD}"></path>
          <path class="edge-arrow" d="${geom.arrowD}" fill="${color}"></path>
        </g>`;
      }).join('');
    }

    _nodeSwatch(n, result) {
      if (n.missing) {
        return `<rect x="-76" y="-13" width="26" height="26" rx="8" fill="#fee2e2" stroke="#fca5a5" stroke-width="1.2"/>
          <text x="-63" y="5" class="node-aa" style="fill:#dc2626">?</text>`;
      }
      if (n.category === 'color') {
        const fill = result && result.ok && util.isColorString(result.final) ? result.final : '#e2e8f0';
        return `<rect x="-76" y="-13" width="26" height="26" rx="8" fill="${util.escapeHtml(fill)}" stroke="rgba(15,23,42,.18)" stroke-width="1"/>`;
      }
      if (n.category === 'spacing') {
        const px = result && result.ok ? parseFloat(result.final) || 0 : 0;
        const w = util.clamp(6 + Math.log2(Math.max(1, px)) * 6, 8, 22);
        return `<rect x="-76" y="-13" width="26" height="26" rx="8" fill="#e0f2fe"/>
          <rect x="${(-63 - w / 2).toFixed(1)}" y="-3" width="${w.toFixed(1)}" height="6" rx="3" fill="#0284c7"/>`;
      }
      if (n.category === 'font') {
        return `<rect x="-76" y="-13" width="26" height="26" rx="8" fill="#f3e8ff"/>
          <text x="-63" y="5" class="node-aa">Aa</text>`;
      }
      return `<rect x="-76" y="-13" width="26" height="26" rx="8" fill="#fef3c7"/>
        <path d="M-63,-8 L-55,0 L-63,8 L-71,0 Z" fill="#d97706" opacity=".92"/>`;
    }

    _nodeValueLabel(n, result) {
      if (n.missing) return { text: '缺失目标', err: true };
      if (result && result.ok) return { text: util.truncateMono(result.final, 21), err: false };
      const code = result && result.error ? result.error.code : '';
      if (code === 'cycle') return { text: '循环引用', err: true };
      if (code === 'missing-token') return { text: '引用断链', err: true };
      return { text: '解析失败', err: true };
    }

    _nodeFlags(n, an, activeConflict, crossConflict) {
      const flags = [];
      if (an.cycleInfo.cyclicNodeIds.includes(n.id)) {
        flags.push(`<circle cx="82" cy="-23" r="7.5" fill="#dc2626" stroke="#fff" stroke-width="1.4"/>
          <text class="flag-text" x="82" y="-22.5" style="font-size:10px">↻</text>`);
      } else if (activeConflict.has(n.id)) {
        flags.push(`<circle cx="82" cy="-23" r="7.5" fill="#d97706" stroke="#fff" stroke-width="1.4"/>
          <text class="flag-text" x="82" y="-22.5">!</text>`);
      } else if (crossConflict.has(n.id)) {
        flags.push(`<circle cx="82" cy="-23" r="4.5" fill="#d97706" stroke="#fff" stroke-width="1.2"/>`);
      } else if (an.unused.includes(n.id)) {
        flags.push(`<circle cx="82" cy="-23" r="6.5" fill="#ffffff" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="2.5 2"/>`);
      }
      return flags.join('');
    }

    _buildNodes(nodeList, an, resMap, selectedId, activeConflict, crossConflict) {
      return nodeList.map((n) => {
        const p = this._pos.get(n.id);
        if (!p) return '';
        const result = n.missing ? null : resMap.get(n.id);
        const label = this._nodeValueLabel(n, result);
        const classes = ['node'];
        if (n.missing) classes.push('is-missing');
        if (n.id === selectedId) classes.push('is-selected');
        if (an.cycleInfo.cyclicNodeIds.includes(n.id)) classes.push('is-cycle');
        if (an.unused.includes(n.id)) classes.push('is-unused');
        if (activeConflict.has(n.id)) classes.push('is-conflict');
        else if (crossConflict.has(n.id)) classes.push('is-cross');
        const tipValue = result && result.ok ? result.final : label.text;
        return `<g class="${classes.join(' ')}" data-id="${util.escapeHtml(n.id)}" transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})">
          <title>${util.escapeHtml(n.id)}&#10;${util.escapeHtml(tipValue)}</title>
          <rect class="node-card" x="-86" y="-23" width="172" height="46" rx="11"></rect>
          ${this._nodeSwatch(n, result)}
          <text class="node-id" x="-40" y="-5">${util.escapeHtml(util.truncateMono(n.id, 19))}</text>
          <text class="node-val ${label.err ? 'err' : ''}" x="-40" y="12">${util.escapeHtml(label.text)}</text>
          ${this._nodeFlags(n, an, activeConflict, crossConflict)}
        </g>`;
      }).join('');
    }

    _updateGeometry() {
      if (!this._nodesLayer) return;
      this._nodesLayer.querySelectorAll('g.node').forEach((g) => {
        const p = this._pos.get(g.dataset.id);
        if (p) g.setAttribute('transform', 'translate(' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ')');
      });
      this._edgesLayer.querySelectorAll('.edge-group').forEach((g) => {
        const e = this._edgeMap.get(g.dataset.edgeKey);
        if (!e) return;
        const geom = this._edgeGeometry(e);
        if (!geom) return;
        const line = g.querySelector('.edge-line');
        const arrow = g.querySelector('.edge-arrow');
        if (line) line.setAttribute('d', geom.lineD);
        if (arrow) arrow.setAttribute('d', geom.arrowD);
      });
    }

    _applyView() {
      const v = this._view;
      this._viewport.setAttribute('transform', 'translate(' + v.x.toFixed(1) + ' ' + v.y.toFixed(1) + ') scale(' + v.k.toFixed(3) + ')');
      if (this._zoomTag) this._zoomTag.textContent = Math.round(v.k * 100) + '%';
    }

    _applyHover() {
      if (!this._edgesLayer) return;
      const active = this._hoverId || TDG.store.state.selectedId;
      const adjacent = new Set();
      if (active) {
        for (const e of this._edgeMap.values()) {
          if (e.from === active) adjacent.add(e.to);
          if (e.to === active) adjacent.add(e.from);
        }
      }
      this._edgesLayer.querySelectorAll('.edge-group').forEach((g) => {
        const e = this._edgeMap.get(g.dataset.edgeKey);
        const connected = active && e && (e.from === active || e.to === active);
        g.classList.toggle('hot', !!connected);
        g.classList.toggle('dim', !!active && !connected);
      });
      this._nodesLayer.querySelectorAll('g.node').forEach((g) => {
        const id = g.dataset.id;
        g.classList.toggle('is-dim', !!active && id !== active && !adjacent.has(id));
      });
    }

    _svgSize() {
      const rect = this._svg.getBoundingClientRect();
      return { w: rect.width || 800, h: rect.height || 600 };
    }

    _zoomAt(mx, my, factor) {
      const v = this._view;
      const nextK = util.clamp(v.k * factor, 0.25, 2.6);
      v.x = mx - (mx - v.x) * (nextK / v.k);
      v.y = my - (my - v.y) * (nextK / v.k);
      v.k = nextK;
      this._applyView();
    }

    _fit() {
      if (!this._pos || this._pos.size === 0) return;
      let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
      for (const p of this._pos.values()) {
        minX = Math.min(minX, p.x - CARD_HW); maxX = Math.max(maxX, p.x + CARD_HW);
        minY = Math.min(minY, p.y - CARD_HH); maxY = Math.max(maxY, p.y + CARD_HH);
      }
      const { w, h } = this._svgSize();
      const bw = maxX - minX + 48;
      const bh = maxY - minY + 48;
      const k = util.clamp(Math.min((w - 36) / bw, (h - 36) / bh), 0.2, 1.6);
      this._view.k = k;
      this._view.x = w / 2 - ((minX + maxX) / 2) * k;
      this._view.y = h / 2 - ((minY + maxY) / 2) * k;
      this._fitted = true;
      this._applyView();
    }

    centerNode(id) {
      const p = this._pos && this._pos.get(id);
      if (!p) return;
      const { w, h } = this._svgSize();
      this._view.k = util.clamp(Math.max(this._view.k, 1.05), 0.4, 2);
      this._view.x = w / 2 - p.x * this._view.k;
      this._view.y = h / 2 - p.y * this._view.k;
      this._applyView();
      const g = this._nodesLayer.querySelector('g.node[data-id="' + id.replace(/"/g, '\\"') + '"]');
      if (g) {
        g.classList.remove('pulse');
        void g.getBoundingClientRect();
        g.classList.add('pulse');
        setTimeout(() => g.classList.remove('pulse'), 2000);
      }
    }

    _onTool(act) {
      const { w, h } = this._svgSize();
      if (act === 'zoom-in') this._zoomAt(w / 2, h / 2, 1.25);
      else if (act === 'zoom-out') this._zoomAt(w / 2, h / 2, 1 / 1.25);
      else if (act === 'fit') this._fit();
      else if (act === 'relayout') {
        this._pos = null;
        this._sig = '';
        this._fitted = false;
        this._render();
        requestAnimationFrame(() => this._fit());
        TDG.toast('已按依赖层级重新布局', 'info');
      }
    }

    _onWheel(e) {
      e.preventDefault();
      const rect = this._svg.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * 0.0012);
      this._zoomAt(mx, my, factor);
    }

    _onPointerDown(e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const nodeEl = e.target.closest ? e.target.closest('g.node') : null;
      if (nodeEl) {
        const id = nodeEl.dataset.id;
        const p = this._pos.get(id);
        if (!p) return;
        this._drag = {
          type: 'node', id, startClientX: e.clientX, startClientY: e.clientY,
          startPos: { x: p.x, y: p.y }, moved: false,
          missing: nodeEl.classList.contains('is-missing')
        };
        this._svg.style.cursor = 'grabbing';
      } else {
        this._drag = {
          type: 'pan', startX: e.clientX, startY: e.clientY,
          viewX: this._view.x, viewY: this._view.y, moved: false,
          onBg: e.target.classList && e.target.classList.contains('bg')
        };
        this._svg.classList.add('panning');
      }
    }

    _onPointerMove(e) {
      const d = this._drag;
      if (!d) return;
      const dxScreen = e.clientX - d.startClientX;
      const dyScreen = e.clientY - d.startClientY;
      if (Math.abs(dxScreen) + Math.abs(dyScreen) > 4) d.moved = true;
      if (d.type === 'node') {
        const p = this._pos.get(d.id);
        if (!p) return;
        p.x = d.startPos.x + dxScreen / this._view.k;
        p.y = d.startPos.y + dyScreen / this._view.k;
        this._updateGeometry();
      } else {
        this._view.x = d.viewX + dxScreen;
        this._view.y = d.viewY + dyScreen;
        this._applyView();
      }
    }

    _onPointerUp() {
      const d = this._drag;
      if (!d) return;
      this._drag = null;
      this._svg.classList.remove('panning');
      this._svg.style.cursor = '';
      if (!d.moved && d.type === 'node') {
        if (d.missing) {
          const occ = TDG.store.getAnalysis().brokenRefs.find((b) => b.to === d.id);
          if (occ) TDG.store.highlightIssue(occ.key);
          else TDG.store.select(d.id);
        } else {
          TDG.store.select(d.id);
        }
      } else if (!d.moved && d.type === 'pan' && d.onBg) {
        TDG.store.select(null);
      }
    }

    _onPointerOver(e) {
      const nodeEl = e.target.closest ? e.target.closest('g.node') : null;
      if (nodeEl && nodeEl.dataset.id !== this._hoverId) {
        this._hoverId = nodeEl.dataset.id;
        this._applyHover();
      }
    }

    _onPointerOut(e) {
      const nodeEl = e.target.closest ? e.target.closest('g.node') : null;
      if (!nodeEl) return;
      const related = e.relatedTarget;
      const toNode = related && related.closest ? related.closest('g.node') : null;
      if (!toNode || toNode.dataset.id !== this._hoverId) {
        this._hoverId = null;
        this._applyHover();
      }
    }
  }

  const STYLES = `
    ${TDG.sharedCss}
    :host { display: flex; flex-direction: column; min-height: 0; height: 100%; }
    .graph-shell { position: relative; flex: 1; min-height: 0; overflow: hidden; border-radius: 12px;
      background:
        radial-gradient(circle at 50% 0%, #ffffff 0%, #f4f6fb 70%),
        #f4f6fb; }
    .svg { width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
    .svg.panning { cursor: grabbing; }
    .bg { fill: transparent; }
    .viewport { will-change: transform; }
    .edge-line { fill: none; stroke: #b6c2d2; stroke-width: 1.3; transition: opacity .15s, stroke .15s; }
    .edge-line.cycle { stroke: #dc2626; stroke-width: 1.9; }
    .edge-line.broken { stroke: #ef4444; stroke-width: 1.8; stroke-dasharray: 6 5; }
    .edge-arrow { transition: opacity .15s; }
    .edge-group.dim .edge-line, .edge-group.dim .edge-arrow { opacity: .12; }
    .edge-group.hot .edge-line { stroke: #6366f1; stroke-width: 2.2; opacity: 1; }
    .edge-group.hot.cycle .edge-line { stroke: #dc2626; }
    .edge-group.hot.broken .edge-line { stroke: #ef4444; }
    g.node { cursor: pointer; }
    .node-card { fill: #ffffff; stroke: #d4dce8; stroke-width: 1.2; transition: stroke .15s, stroke-width .15s; }
    g.node:hover .node-card { stroke: #818cf8; stroke-width: 2; }
    g.node.is-selected .node-card { stroke: #6366f1; stroke-width: 2.4; }
    g.node.is-cycle .node-card { stroke: #dc2626; stroke-width: 2; }
    g.node.is-unused .node-card { stroke: #b6c2d2; stroke-dasharray: 4 3; }
    g.node.is-conflict .node-card { stroke: #d97706; stroke-width: 2; }
    g.node.is-cross .node-card { stroke: #f59e0b; stroke-width: 1.4; stroke-dasharray: 3 3; }
    g.node.is-missing .node-card { fill: #fef2f2; stroke: #ef4444; stroke-width: 1.8; stroke-dasharray: 5 4; }
    g.node.is-dim { opacity: .32; }
    .node-id { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; font-weight: 700; fill: #0f172a; }
    .node-val { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 9.5px; fill: #64748b; }
    .node-val.err { fill: #dc2626; font-weight: 700; }
    .node-aa { font-size: 13px; font-weight: 800; fill: #6d28d9; font-family: Georgia, serif; text-anchor: middle; }
    .flag-text { font-size: 9px; font-weight: 800; fill: #fff; text-anchor: middle; dominant-baseline: central; font-family: ui-sans-serif, system-ui; }
    g.node.pulse .node-card { animation: node-pulse .9s ease 2; }
    @keyframes node-pulse { 0%,100% { filter: drop-shadow(0 0 0 rgba(99,102,241,0)); } 50% { filter: drop-shadow(0 0 10px rgba(99,102,241,.65)); } }
    .toolbar { position: absolute; top: 12px; left: 12px; display: flex; align-items: center; gap: 4px;
      background: rgba(255,255,255,.92); border: 1px solid #e2e8f0; border-radius: 10px; padding: 4px;
      box-shadow: 0 4px 14px rgba(15,23,42,.08); backdrop-filter: blur(6px); }
    .tool-btn { width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 7px; background: transparent; color: #475569; cursor: pointer; }
    .tool-btn:hover { background: #eef2ff; color: #4f46e5; }
    .tool-text { width: auto; padding: 0 10px; font-size: 12px; font-weight: 700; }
    .zoom-tag { font-size: 11px; font-family: ui-monospace, monospace; color: #64748b; padding: 0 8px; min-width: 42px; text-align: center; }
    .legend { position: absolute; top: 12px; right: 12px; background: rgba(255,255,255,.92); border: 1px solid #e2e8f0; border-radius: 10px; padding: 9px 12px;
      box-shadow: 0 4px 14px rgba(15,23,42,.08); backdrop-filter: blur(6px); font-size: 11px; color: #475569; max-width: 230px; }
    .legend-row { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; }
    .legend-row + .legend-row { margin-top: 6px; }
    .leg-item { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; font-weight: 600; }
    .leg-dot { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
    .mark-unused { width: 12px; height: 12px; border-radius: 3px; border: 1.4px dashed #94a3b8; background: #fff; display: inline-block; }
    .mark-conflict { width: 12px; height: 12px; border-radius: 3px; border: 2px solid #d97706; background: #fff; display: inline-block; }
    .hint { position: absolute; bottom: 10px; left: 50%; transform: translateX(-50%); font-size: 11px; color: #94a3b8;
      background: rgba(255,255,255,.8); padding: 4px 12px; border-radius: 999px; border: 1px solid #eef2f7; white-space: nowrap; pointer-events: none; }
    @media (max-width: 1200px) { .legend { display: none; } .hint { display: none; } }
  `;

  customElements.define('token-graph', TokenGraph);
})(typeof window !== 'undefined' ? window : globalThis);
