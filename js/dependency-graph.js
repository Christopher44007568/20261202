/*
 * <dependency-graph> —— 基于 Web Components + SVG 的交互式应急依赖图
 * 纯展示/交互组件：布局坐标来自数据 col/row，所有调度与仿真结果由 js/engine.js 计算。
 *
 * 用法：
 *   const graph = document.querySelector('dependency-graph');
 *   graph.update({ model, view, selectedId });
 * 事件（bubbles + composed）：
 *   graph-select { detail:{ id } }  单击节点
 *   graph-fail   { detail:{ id } }  双击节点（请求模拟该任务失败）
 */
(function () {
  'use strict';

  var VW = 2000;
  var VH = 1080;
  var COL_DX = 196;
  var ROW_DY = 128;
  var X0 = 110;
  var Y0 = 70;
  var ROW_BASE = 3.0;
  var NW = 176;
  var NH = 68;
  var HW = NW / 2;
  var HH = NH / 2;

  var CSS = [
    ':host{display:block;width:100%;height:100%;min-height:520px;}',
    '*{box-sizing:border-box;}',
    '.frame{position:relative;width:100%;height:100%;}',
    '.svg{width:100%;height:100%;display:block;border-radius:16px;touch-action:none;cursor:grab;',
    'background-color:#f8fafc;background-image:radial-gradient(#d6deea 1.1px,transparent 1.1px);background-size:24px 24px;',
    'box-shadow:inset 0 0 0 1px #e2e8f0;}',
    '.svg.dragging{cursor:grabbing;}',
    '.zoom-ctrl{position:absolute;right:14px;top:14px;display:flex;flex-direction:column;gap:6px;z-index:5;}',
    '.zoom-ctrl button{width:34px;height:34px;border-radius:10px;border:1px solid #cbd5e1;background:rgba(255,255,255,.94);',
    'color:#334155;font-size:16px;line-height:1;cursor:pointer;box-shadow:0 2px 6px rgba(15,23,42,.10);}',
    '.zoom-ctrl button:hover{background:#fff;border-color:#2563eb;color:#2563eb;}',
    '.hint{position:absolute;left:14px;bottom:12px;font-size:11.5px;color:#64748b;background:rgba(255,255,255,.88);',
    'padding:5px 12px;border-radius:999px;border:1px solid #e2e8f0;pointer-events:none;z-index:5;}',
    '.edge{pointer-events:none;}',
    '.edge-line{fill:none;stroke-linecap:round;}',
    '.e-hard .edge-line{stroke:#94a3b8;stroke-width:2.4;}',
    '.e-soft .edge-line{stroke:#2dd4bf;stroke-width:2.2;stroke-dasharray:8 6;}',
    '.e-active .edge-line{stroke:#059669;stroke-width:3;}',
    '.e-active-soft .edge-line{stroke:#0d9488;stroke-width:2.6;stroke-dasharray:8 6;}',
    '.e-dead .edge-line{stroke:#dc2626;stroke-width:2.6;stroke-dasharray:9 6;}',
    '.e-rejected .edge-line{stroke:#a78bfa;stroke-width:2.2;stroke-dasharray:5 6;opacity:.9;}',
    '.edge-flow{fill:none;stroke-linecap:round;stroke-width:2.8;stroke-dasharray:1 13;animation:flow .8s linear infinite;}',
    '.e-active .edge-flow{stroke:#6ee7b7;}',
    '.e-active-soft .edge-flow{stroke:#5eead4;}',
    '@keyframes flow{to{stroke-dashoffset:-14;}}',
    '.edge-label rect{fill:rgba(255,255,255,.95);}',
    '.edge-label text{font-size:11px;font-weight:700;text-anchor:middle;dominant-baseline:central;}',
    '.lbl-alt rect{stroke:#c4b5fd;stroke-width:1;} .lbl-alt text{fill:#7c3aed;}',
    '.lbl-chosen rect{stroke:#6ee7b7;stroke-width:1;} .lbl-chosen text{fill:#047857;}',
    '.lbl-rejected rect{stroke:#ddd6fe;stroke-width:1;} .lbl-rejected text{fill:#8b5cf6;}',
    '.node{cursor:pointer;}',
    '.node .node-box{fill:#ffffff;stroke:#64748b;stroke-width:1.6;transition:stroke .15s,stroke-width .15s;}',
    '.node:hover .node-box{stroke:#2563eb;stroke-width:2.4;}',
    '.node text{pointer-events:none;}',
    '.n-id{font-size:13px;font-weight:800;fill:#0f172a;letter-spacing:.3px;font-family:ui-monospace,Menlo,Consolas,monospace;}',
    '.n-dur{font-size:11.5px;font-weight:700;fill:#64748b;font-family:ui-monospace,Menlo,Consolas,monospace;}',
    '.n-name{font-size:13.5px;font-weight:600;fill:#1e293b;font-family:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;}',
    '.n-meta{font-size:10.5px;fill:#64748b;font-family:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;}',
    '.n-time{font-weight:800;}',
    '.sel-ring{fill:none;stroke:#2563eb;stroke-width:2.6;opacity:0;}',
    '.node.selected .sel-ring{opacity:1;}',
    '.node.st-standby .node-box{fill:#faf5ff;stroke:#c4b5fd;stroke-dasharray:6 4;}',
    '.node.st-rejected .node-box{fill:#f5f3ff;stroke:#a78bfa;stroke-width:2;stroke-dasharray:6 4;}',
    '.node.st-rejected .n-id{fill:#6d28d9;}',
    '.node.st-failed .node-box{fill:#fef2f2;stroke:#dc2626;stroke-width:2.6;}',
    '.node.st-failed .n-id,.node.st-failed .n-name{fill:#991b1b;}',
    '.node.st-blocked .node-box{fill:#fee2e2;stroke:#b91c1c;stroke-width:2.4;stroke-dasharray:7 4;}',
    '.node.st-blocked .n-id,.node.st-blocked .n-name{fill:#7f1d1d;}',
    '.node.st-window .node-box{stroke:#d97706;stroke-width:2.6;}',
    '.node.st-window.selected .sel-ring{stroke:#d97706;}',
    '.node.branch-active .node-box{stroke:#059669;stroke-width:2.8;filter:drop-shadow(0 0 7px rgba(16,185,129,.45));}',
    '.node.mutex .node-box{stroke:#ea580c !important;stroke-width:3;animation:mutexPulse 1.1s ease-in-out infinite;}',
    '@keyframes mutexPulse{0%,100%{filter:drop-shadow(0 0 2px rgba(234,88,12,.35));}50%{filter:drop-shadow(0 0 10px rgba(234,88,12,.85));}}',
    '.badge-text{font-size:10px;font-weight:800;fill:#fff;text-anchor:middle;dominant-baseline:central;font-family:"PingFang SC","Microsoft YaHei",sans-serif;}',
    '.node:focus{outline:none;}',
    '.node:focus-visible .node-box{stroke:#2563eb;stroke-width:3;}',
    '@media (max-width:640px){.hint{display:none;}}'
  ].join('\n');

  function layout(node) {
    return { x: X0 + node.col * COL_DX, y: Y0 + (node.row + ROW_BASE) * ROW_DY };
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"]/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch];
    });
  }

  function truncate(text, max) {
    var s = String(text || '');
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
  }

  function borderPoint(center, target) {
    var dx = target.x - center.x;
    var dy = target.y - center.y;
    var tx = HW / Math.max(Math.abs(dx), 1e-6);
    var ty = HH / Math.max(Math.abs(dy), 1e-6);
    var t = Math.min(tx, ty) * 0.985;
    return { x: center.x + dx * t, y: center.y + dy * t };
  }

  function curvePath(p0, p1) {
    var dx = p1.x - p0.x;
    var dy = p1.y - p0.y;
    var c1, c2;
    if (Math.abs(dx) >= Math.abs(dy)) {
      var offX = Math.max(42, Math.min(132, Math.abs(dx) * 0.45));
      c1 = { x: p0.x + (dx >= 0 ? offX : -offX), y: p0.y };
      c2 = { x: p1.x - (dx >= 0 ? offX : -offX), y: p1.y };
    } else {
      var offY = Math.max(30, Math.min(110, Math.abs(dy) * 0.45));
      c1 = { x: p0.x, y: p0.y + (dy >= 0 ? offY : -offY) };
      c2 = { x: p1.x, y: p1.y - (dy >= 0 ? offY : -offY) };
    }
    return {
      d: 'M' + p0.x + ',' + p0.y + ' C' + c1.x + ',' + c1.y + ' ' + c2.x + ',' + c2.y + ' ' + p1.x + ',' + p1.y,
      mid: {
        x: 0.125 * p0.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * p1.x,
        y: 0.125 * p0.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * p1.y
      }
    };
  }

  var EDGE_STYLE = {
    hard:         { cls: 'e-hard',         marker: 'ag-hard' },
    soft:         { cls: 'e-soft',         marker: 'ag-soft' },
    active:       { cls: 'e-active',       marker: 'ag-active', flow: true },
    'active-soft':{ cls: 'e-active-soft',  marker: 'ag-active-soft', flow: true },
    dead:         { cls: 'e-dead',         marker: 'ag-dead' },
    rejected:     { cls: 'e-rejected',     marker: 'ag-rejected' }
  };

  class DependencyGraph extends HTMLElement {
    constructor() {
      super();
      this.model = null;
      this.view = null;
      this.selectedId = null;
      this.viewT = { x: 0, y: 0, k: 1 };
      this.drag = null;
      this.suppressClick = false;
    }

    connectedCallback() {
      if (this._built) return;
      this._built = true;
      var root = this.attachShadow({ mode: 'open' });
      root.innerHTML =
        '<style>' + CSS + '</style>' +
        '<div class="frame">' +
        '<svg class="svg" viewBox="0 0 ' + VW + ' ' + VH + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="应急任务依赖关系图">' +
        '<defs>' +
        '<marker id="ag-hard" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#94a3b8"/></marker>' +
        '<marker id="ag-soft" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#2dd4bf"/></marker>' +
        '<marker id="ag-active" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#059669"/></marker>' +
        '<marker id="ag-active-soft" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#0d9488"/></marker>' +
        '<marker id="ag-dead" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#dc2626"/></marker>' +
        '<marker id="ag-rejected" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#a78bfa"/></marker>' +
        '<marker id="ag-alt" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#8b5cf6"/></marker>' +
        '<marker id="ag-chosen" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#059669"/></marker>' +
        '<pattern id="hatch-red" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
        '<rect width="8" height="8" fill="rgba(220,38,38,0.07)"/><line x1="0" y1="0" x2="0" y2="8" stroke="#dc2626" stroke-width="2" opacity="0.32"/></pattern>' +
        '</defs>' +
        '<g class="viewport"></g>' +
        '</svg>' +
        '<div class="zoom-ctrl">' +
        '<button type="button" data-z="in" title="放大">＋</button>' +
        '<button type="button" data-z="out" title="缩小">－</button>' +
        '<button type="button" data-z="fit" title="适应视图">⤢</button>' +
        '</div>' +
        '<div class="hint">滚轮缩放 · 拖拽平移 · 单击节点查看详情 · 双击节点模拟失败</div>' +
        '</div>';

      this.svg = root.querySelector('.svg');
      this.viewport = root.querySelector('.viewport');
      this._pos = new Map();
      if (this.model) {
        this.model.nodes.forEach((n) => this._pos.set(n.id, layout(n)));
      }
      this.bindInteraction();
      this.applyTransform();
      this.render();
    }

    update(payload) {
      if (payload.model) {
        this.model = payload.model;
        this._pos = new Map();
        this.model.nodes.forEach((n) => this._pos.set(n.id, layout(n)));
      }
      if (Object.prototype.hasOwnProperty.call(payload, 'view')) this.view = payload.view;
      if (Object.prototype.hasOwnProperty.call(payload, 'selectedId')) this.selectedId = payload.selectedId;
      this.render();
    }

    render() {
      if (!this._built || !this.model || !this.view) return;
      this.viewport.innerHTML = this.layerEdges() + this.layerAltLinks() + this.layerNodes();
    }

    applyTransform() {
      var t = this.viewT;
      this.viewport.setAttribute('transform', 'translate(' + t.x + ',' + t.y + ') scale(' + t.k + ')');
    }

    toViewBox(clientX, clientY) {
      var pt = this.svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      return pt.matrixTransform(this.svg.getScreenCTM().inverse());
    }

    zoomAt(px, py, factor) {
      var t = this.viewT;
      var nk = Math.max(0.35, Math.min(4, t.k * factor));
      var ratio = nk / t.k;
      t.x = px - (px - t.x) * ratio;
      t.y = py - (py - t.y) * ratio;
      t.k = nk;
      this.applyTransform();
    }

    bindInteraction() {
      var self = this;
      function onPointerMove(ev) {
        if (!self.drag) return;
        var ctm = self.svg.getScreenCTM();
        var scale = ctm ? ctm.a : 1;
        var dx = (ev.clientX - self.drag.x) / scale;
        var dy = (ev.clientY - self.drag.y) / scale;
        if (Math.abs(ev.clientX - self.drag.x) + Math.abs(ev.clientY - self.drag.y) > 5) self.drag.moved = true;
        self.viewT.x = self.drag.tx + dx;
        self.viewT.y = self.drag.ty + dy;
        self.applyTransform();
      }
      function onPointerUp() {
        if (!self.drag) return;
        self.suppressClick = self.drag.moved;
        self.drag = null;
        self.svg.classList.remove('dragging');
        document.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('pointerup', onPointerUp);
        document.removeEventListener('pointercancel', onPointerUp);
      }
      this.svg.addEventListener('pointerdown', function (ev) {
        if (ev.button !== 0) return;
        self.drag = { x: ev.clientX, y: ev.clientY, tx: self.viewT.x, ty: self.viewT.y, moved: false };
        self.svg.classList.add('dragging');
        document.addEventListener('pointermove', onPointerMove);
        document.addEventListener('pointerup', onPointerUp);
        document.addEventListener('pointercancel', onPointerUp);
      });
      this.svg.addEventListener('click', function (ev) {
        if (self.suppressClick) { self.suppressClick = false; return; }
        var nodeEl = ev.target.closest ? ev.target.closest('[data-node-id]') : null;
        if (!nodeEl) return;
        var id = nodeEl.getAttribute('data-node-id');
        self.selectedId = id;
        self.render();
        self.dispatchEvent(new CustomEvent('graph-select', { detail: { id: id }, bubbles: true, composed: true }));
      });
      this.svg.addEventListener('dblclick', function (ev) {
        var nodeEl = ev.target.closest ? ev.target.closest('[data-node-id]') : null;
        if (!nodeEl) return;
        var id = nodeEl.getAttribute('data-node-id');
        self.selectedId = id;
        self.render();
        self.dispatchEvent(new CustomEvent('graph-fail', { detail: { id: id }, bubbles: true, composed: true }));
      });
      this.svg.addEventListener('wheel', function (ev) {
        ev.preventDefault();
        var p = self.toViewBox(ev.clientX, ev.clientY);
        self.zoomAt(p.x, p.y, ev.deltaY < 0 ? 1.12 : 1 / 1.12);
      }, { passive: false });
      this.svg.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter' && ev.key !== ' ') return;
        var nodeEl = ev.target.closest ? ev.target.closest('[data-node-id]') : null;
        if (!nodeEl) return;
        ev.preventDefault();
        var id = nodeEl.getAttribute('data-node-id');
        self.selectedId = id;
        self.render();
        self.dispatchEvent(new CustomEvent('graph-select', { detail: { id: id }, bubbles: true, composed: true }));
      });
      this.shadowRoot.querySelector('.zoom-ctrl').addEventListener('click', function (ev) {
        var btn = ev.target.closest('button[data-z]');
        if (!btn) return;
        var action = btn.getAttribute('data-z');
        if (action === 'in') self.zoomAt(VW / 2, VH / 2, 1.25);
        else if (action === 'out') self.zoomAt(VW / 2, VH / 2, 1 / 1.25);
        else { self.viewT = { x: 0, y: 0, k: 1 }; self.applyTransform(); }
      });
    }

    layerEdges() {
      var self = this;
      return this.model.edges.map(function (e) {
        var s = self.view.edgeState.get(e.from + '->' + e.to) || (e.type === 'soft' ? 'soft' : 'hard');
        var style = EDGE_STYLE[s] || EDGE_STYLE.hard;
        var a = self._pos.get(e.from);
        var b = self._pos.get(e.to);
        if (!a || !b) return '';
        var p0 = borderPoint(a, b);
        var p1 = borderPoint(b, a);
        var geo = curvePath(p0, p1);
        if (e.controls && e.controls.length === 2) {
          var c1 = layout({ col: e.controls[0][0], row: e.controls[0][1] });
          var c2 = layout({ col: e.controls[1][0], row: e.controls[1][1] });
          geo = { d: 'M' + p0.x + ',' + p0.y + ' C' + c1.x + ',' + c1.y + ' ' + c2.x + ',' + c2.y + ' ' + p1.x + ',' + p1.y, mid: geo.mid };
        }
        var flow = style.flow ? '<path class="edge-flow" d="' + geo.d + '"/>' : '';
        return '<g class="edge ' + style.cls + '" data-edge="' + esc(e.from) + '->' + esc(e.to) + '">' +
          '<path class="edge-line" d="' + geo.d + '" marker-end="url(#' + style.marker + ')"/>' +
          flow + '</g>';
      }).join('');
    }

    layerAltLinks() {
      var self = this;
      return this.view.altLinks.map(function (link) {
        var a = self._pos.get(link.from);
        var b = self._pos.get(link.to);
        if (!a || !b) return '';
        var p0 = borderPoint(a, b);
        var p1 = borderPoint(b, a);
        var geo = curvePath(p0, p1);
        var cls = link.state === 'chosen' ? 'a-chosen' : link.state === 'rejected' ? 'a-rejected' : 'a-normal';
        var marker = link.state === 'chosen' ? 'ag-chosen' : link.state === 'rejected' ? 'ag-rejected' : 'ag-alt';
        var labelCls = link.state === 'chosen' ? 'lbl-chosen' : link.state === 'rejected' ? 'lbl-rejected' : 'lbl-alt';
        var w = link.label.length * 11 + 14;
        var flow = link.state === 'chosen' ? '<path class="edge-flow" d="' + geo.d + '"/>' : '';
        return '<g class="edge ' + cls + '">' +
          '<path class="edge-line" d="' + geo.d + '" marker-end="url(#' + marker + ')"/>' +
          flow +
          '<g class="edge-label ' + labelCls + '" transform="translate(' + geo.mid.x + ',' + geo.mid.y + ')">' +
          '<rect x="' + (-w / 2) + '" y="-9" width="' + w + '" height="18" rx="9"/>' +
          '<text y="0.5">' + esc(link.label) + '</text></g></g>';
      }).join('');
    }

    badge(cx, cy, color, label, radius) {
      var r = radius || 11;
      return '<g transform="translate(' + cx + ',' + cy + ')">' +
        '<circle r="' + r + '" fill="' + color + '" stroke="#ffffff" stroke-width="2"/>' +
        '<text class="badge-text" y="0.5" style="font-size:' + (label.length > 1 ? 9 : 12) + 'px">' + esc(label) + '</text></g>';
    }

    layerNodes() {
      var self = this;
      var baseMinutes = (this.model.meta && this.model.meta.baseMinutes) || 480;
      var resName = new Map((this.model.resources || []).map(function (r) { return [r.id, r.name]; }));

      return this.model.nodes.map(function (n) {
        var p = self._pos.get(n.id);
        var st = self.view.nodeState.get(n.id) || { status: 'standby', start: null, end: null, reasons: [], mutex: false, branchActive: false };
        var cls = 'node st-' + st.status +
          (self.selectedId === n.id ? ' selected' : '') +
          (st.branchActive ? ' branch-active' : '') +
          (st.mutex ? ' mutex' : '');

        var timeText = st.start != null ? EmergencyEngine.clockAt(st.start, baseMinutes) : '';
        var timeColor = st.status === 'window' ? '#b45309' : '#047857';
        var metaContent = esc(truncate(n.role, 8));
        if (timeText) {
          metaContent += ' · <tspan class="n-time" fill="' + timeColor + '">' + timeText + '</tspan>';
        }

        var badges = '';
        if (st.mutex) badges += self.badge(-78, -28, '#ea580c', '互', 10);
        if (st.status === 'failed') badges += self.badge(78, -28, '#dc2626', '✕', 11);
        else if (st.status === 'blocked') badges += self.badge(78, -28, '#b91c1c', '阻', 11);
        else if (st.status === 'window') badges += self.badge(78, -28, '#d97706', '!', 11);
        else if (st.branchActive) badges += self.badge(78, -28, '#059669', '替', 11);
        else if (st.status === 'standby' || st.status === 'rejected') badges += self.badge(78, -28, '#8b5cf6', '备', 11);

        var winText = EmergencyEngine.clockAt(n.win[0], baseMinutes) + '–' + EmergencyEngine.clockAt(n.win[1], baseMinutes) +
          '（T+' + n.win[0] + '~T+' + n.win[1] + '）';
        var altText = (n.alternatives && n.alternatives.length)
          ? n.alternatives.map(function (a) { return a.id + ' ' + a.label; }).join('；')
          : '无';
        var tipLines = [
          n.id + ' ' + n.name,
          '责任角色：' + n.role,
          '开始窗口：' + winText,
          '最短耗时：' + n.dur + ' 分钟',
          '独占资源：' + (n.res ? resName.get(n.res) + '（' + n.res + '）' : '无'),
          '替代任务：' + altText,
          '当前状态：' + self.statusText(st)
        ];
        if (st.conflict) {
          tipLines.push('窗口冲突：计划开始 T+' + st.conflict.scheduledStart +
            '，晚于窗口上限 T+' + st.conflict.windowHi);
        }
        if (st.reasons && st.reasons.length) tipLines.push('阻断原因：' + st.reasons.join('；'));

        var hatch = st.status === 'blocked'
          ? '<rect x="' + (-HW + 1) + '" y="' + (-HH + 1) + '" width="' + (NW - 2) + '" height="' + (NH - 2) + '" rx="11" fill="url(#hatch-red)"/>'
          : '';

        return '<g class="' + cls + '" data-node-id="' + esc(n.id) + '" transform="translate(' + p.x + ',' + p.y + ')" tabindex="0" role="button" aria-label="' + esc(n.id + ' ' + n.name) + '">' +
          '<title>' + esc(tipLines.join('\n')) + '</title>' +
          '<rect class="sel-ring" x="-93" y="-39" width="186" height="78" rx="15"/>' +
          '<rect class="node-box" x="' + (-HW) + '" y="' + (-HH) + '" width="' + NW + '" height="' + NH + '" rx="12"/>' +
          hatch +
          '<text class="n-id" x="-76" y="-12">' + esc(n.id) + '</text>' +
          '<text class="n-dur" x="76" y="-12" text-anchor="end">' + n.dur + '′</text>' +
          '<text class="n-name" x="-76" y="10">' + esc(truncate(n.name, 10)) + '</text>' +
          '<text class="n-meta" x="-76" y="27">' + metaContent + '</text>' +
          badges +
          '</g>';
      }).join('');
    }

    statusText(st) {
      return {
        ok: '按计划排程',
        window: '时间窗口冲突',
        blocked: '分支阻断，无法继续',
        failed: '任务失败',
        standby: '备用任务（基线不启用）',
        rejected: '候选替代路径（资源互斥，未启用）'
      }[st.status] || st.status;
    }
  }

  if (!customElements.get('dependency-graph')) {
    customElements.define('dependency-graph', DependencyGraph);
  }
})();
