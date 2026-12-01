const NODE_SIZE = { width: 120, height: 64 };

const NODE_META = {
  router: { label: '路由器', icon: 'R', fill: '#dbeafe', stroke: '#2563eb' },
  switch: { label: '交换机', icon: 'S', fill: '#dcfce7', stroke: '#16a34a' },
  host: { label: '主机', icon: 'H', fill: '#fef3c7', stroke: '#d97706' }
};

const DIRECTION_MARKER = {
  bidirectional: '↔',
  egress: '→',
  ingress: '←'
};

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgElement(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }
  return element;
}

export class TopologyCanvas extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._model = null;
    this._selectedId = null;
    this._selectedLinkId = null;
    this._dragState = null;
  }

  connectedCallback() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; position: relative; }
        svg { width: 100%; height: auto; background: #f8fafc;
              border: 1px solid #cbd5e1; border-radius: 8px; }
        .zone-rect { fill: rgba(148, 163, 184, 0.12); stroke: #94a3b8;
                     stroke-dasharray: 8 6; rx: 10; }
        .zone-label { font: 600 13px sans-serif; fill: #475569; }
        .link { stroke: #64748b; stroke-width: 2; fill: none; }
        .link.illegal { stroke: #dc2626; stroke-dasharray: 6 4; }
        .link.selected { stroke: #0f172a; stroke-width: 3; }
        .link-label { font: 11px sans-serif; fill: #334155; }
        .link-label-bg { fill: #ffffff; stroke: #cbd5e1; rx: 4; }
        .node { cursor: grab; }
        .node.dragging { cursor: grabbing; }
        .node.selected .node-frame { stroke-width: 3; stroke: #0f172a; }
        .node-frame { stroke-width: 2; rx: 8; }
        .node-icon { font: 700 18px sans-serif; text-anchor: middle; }
        .node-name { font: 600 12px sans-serif; text-anchor: middle; fill: #1e293b; }
        .node-zone { font: 10px sans-serif; text-anchor: middle; fill: #64748b; }
        .badge { font: 700 11px sans-serif; fill: #fff; text-anchor: middle; }
      </style>
      <svg id="surface" viewBox="0 0 1000 660" role="img" aria-label="网络拓扑画布"></svg>
    `;
    this._surface = this.shadowRoot.getElementById('surface');
    this._boundMove = this._onPointerMove.bind(this);
    this._boundUp = this._onPointerUp.bind(this);
    this._surface.addEventListener('pointerdown', this._onPointerDown.bind(this));
    window.addEventListener('pointermove', this._boundMove);
    window.addEventListener('pointerup', this._boundUp);
  }

  setModel(model) {
    this._model = model;
    model.addEventListener('topology-changed', () => this.render());
    model.addEventListener('node-position-moved', (event) => this._syncNodeTransform(event.detail.nodeId));
    this.render();
  }

  disconnectedCallback() {
    window.removeEventListener('pointermove', this._boundMove);
    window.removeEventListener('pointerup', this._boundUp);
  }

  _syncNodeTransform(nodeId) {
    const node = this._model?.getNode(nodeId);
    const element = this._surface?.querySelector(`[data-node-id="${nodeId}"]`);
    if (node && element) {
      element.setAttribute(
        'transform',
        `translate(${node.position.x}, ${node.position.y})`
      );
      this._syncConnectedLinks(nodeId);
    }
  }

  _syncConnectedLinks(nodeId) {
    for (const link of this._model.links) {
      if (!link.endpoints.some((endpoint) => endpoint.node === nodeId)) continue;
      const [first, second] = link.endpoints;
      const start = this._portAnchor(first.node, first.port);
      const end = this._portAnchor(second.node, second.port);
      const group = this._surface.querySelector(`[data-link-id="${link.id}"]`);
      if (!group || !start || !end) continue;
      const line = group.querySelector('line');
      line.setAttribute('x1', start.x);
      line.setAttribute('y1', start.y);
      line.setAttribute('x2', end.x);
      line.setAttribute('y2', end.y);
      const midX = (start.x + end.x) / 2;
      const midY = (start.y + end.y) / 2;
      const labelBg = group.querySelector('rect');
      const label = group.querySelector('text.link-label');
      if (labelBg && label) {
        const width = Number(labelBg.getAttribute('width'));
        labelBg.setAttribute('x', midX - width / 2);
        labelBg.setAttribute('y', midY - 10);
        label.setAttribute('x', midX);
        label.setAttribute('y', midY + 3);
      }
    }
  }

  selectNode(nodeId) {
    this._selectedId = nodeId;
    this._selectedLinkId = null;
    this.render();
  }

  get selectedId() {
    return this._selectedId;
  }

  render() {
    if (!this._model) return;
    const surface = this._surface;
    surface.replaceChildren();
    this._renderZones(surface);
    this._renderLinks(surface);
    this._renderNodes(surface);
  }

  _renderZones(surface) {
    for (const zone of this._model.zones) {
      const group = svgElement('g');
      group.append(
        svgElement('rect', {
          class: 'zone-rect',
          ...zone.bounds
        })
      );
      const label = svgElement('text', {
        class: 'zone-label',
        x: zone.bounds.x + 12,
        y: zone.bounds.y + 22
      });
      label.textContent = zone.name;
      group.append(label);
      surface.append(group);
    }
  }

  _renderLinks(surface) {
    const defs = svgElement('defs');
    for (const [markerId, color] of [
      ['arrow-normal', '#64748b'],
      ['arrow-illegal', '#dc2626'],
      ['arrow-selected', '#0f172a']
    ]) {
      const marker = svgElement('marker', {
        id: markerId,
        viewBox: '0 0 10 10',
        refX: 9,
        refY: 5,
        markerWidth: 7,
        markerHeight: 7,
        orient: 'auto-start-reverse'
      });
      marker.append(svgElement('path', {
        d: 'M 0 0 L 10 5 L 0 10 z',
        fill: color
      }));
      defs.append(marker);
    }
    surface.append(defs);

    for (const link of this._model.links) {
      const [first, second] = link.endpoints;
      const start = this._portAnchor(first.node, first.port);
      const end = this._portAnchor(second.node, second.port);
      if (!start || !end) continue;

      const illegal = this._model.diagnostics.some(
        (item) => item.rule === 'illegal-zone' && item.linkId === link.id
      );
      const selected = this._selectedLinkId === link.id;
      const marker = illegal ? 'arrow-illegal' : selected ? 'arrow-selected' : 'arrow-normal';

      const group = svgElement('g', { 'data-link-id': link.id });
      group.append(svgElement('line', {
        class: `link${illegal ? ' illegal' : ''}${selected ? ' selected' : ''}`,
        x1: start.x, y1: start.y, x2: end.x, y2: end.y,
        'marker-start': `url(#${marker})`,
        'marker-end': `url(#${marker})`
      }));

      const midX = (start.x + end.x) / 2;
      const midY = (start.y + end.y) / 2;
      const text = `${link.bandwidth}Mbps ${DIRECTION_MARKER[first.direction] ?? ''}`;
      const width = text.length * 6.4 + 10;
      group.append(svgElement('rect', {
        class: 'link-label-bg',
        x: midX - width / 2,
        y: midY - 10,
        width,
        height: 18
      }));
      const label = svgElement('text', {
        class: 'link-label',
        x: midX,
        y: midY + 3,
        'text-anchor': 'middle'
      });
      label.textContent = text;
      group.append(label);
      group.addEventListener('click', () => {
        this._selectedLinkId = link.id;
        this._selectedId = null;
        this.render();
        this.dispatchEvent(new CustomEvent('link-selected', {
          detail: { linkId: link.id }
        }));
      });
      surface.append(group);
    }
  }

  _portAnchor(nodeId, portId) {
    const node = this._model.getNode(nodeId);
    if (!node) return null;
    const portIndex = node.ports.findIndex((port) => port.id === portId);
    const anchor = { x: node.position.x, y: node.position.y };
    if (portIndex < 0) return anchor;
    const offset = ((portIndex + 1) / (node.ports.length + 1)) * NODE_SIZE.width;
    return { x: anchor.x + offset, y: anchor.y + NODE_SIZE.height };
  }

  _renderNodes(surface) {
    for (const node of this._model.nodes) {
      const meta = NODE_META[node.type] ?? NODE_META.host;
      const nodeDiagnostics = this._model.getNodeDiagnostics(node.id);
      const hasError = nodeDiagnostics.some((item) => item.severity === 'error');
      const hasWarning = !hasError && nodeDiagnostics.length > 0;
      const selected = this._selectedId === node.id;

      const group = svgElement('g', {
        class: `node${selected ? ' selected' : ''}`,
        'data-node-id': node.id,
        transform: `translate(${node.position.x}, ${node.position.y})`
      });
      group.append(svgElement('rect', {
        class: 'node-frame',
        width: NODE_SIZE.width,
        height: NODE_SIZE.height,
        fill: meta.fill,
        stroke: hasError ? '#dc2626' : hasWarning ? '#d97706' : meta.stroke
      }));

      const icon = svgElement('text', { class: 'node-icon', x: 18, y: 26 });
      icon.textContent = meta.icon;
      group.append(icon);

      const name = svgElement('text', { class: 'node-name', x: 68, y: 26 });
      name.textContent = node.name;
      group.append(name);

      const zone = svgElement('text', { class: 'node-zone', x: 60, y: 46 });
      zone.textContent = this._model.getZone(node.zone)?.name ?? node.zone;
      group.append(zone);

      if (nodeDiagnostics.length > 0) {
        group.append(svgElement('circle', {
          cx: NODE_SIZE.width - 12,
          cy: 12,
          r: 9,
          fill: hasError ? '#dc2626' : '#d97706'
        }));
        const badge = svgElement('text', {
          class: 'badge',
          x: NODE_SIZE.width - 12,
          y: 16
        });
        badge.textContent = String(nodeDiagnostics.length);
        group.append(badge);
      }

      surface.append(group);
    }
  }

  _onPointerDown(event) {
    const nodeElement = event.target.closest('.node');
    if (!nodeElement) {
      this._selectedId = null;
      this._selectedLinkId = null;
      this.render();
      return;
    }
    const nodeId = nodeElement.dataset.nodeId;
    this._selectedId = nodeId;
    this._selectedLinkId = null;
    const point = this._toSvgPoint(event);
    const node = this._model.getNode(nodeId);
    this._dragState = {
      nodeId,
      offsetX: point.x - node.position.x,
      offsetY: point.y - node.position.y,
      startZone: node.zone
    };
    this.render();
    this._surface.querySelector(`[data-node-id="${nodeId}"]`)?.classList.add('dragging');
    this.dispatchEvent(new CustomEvent('node-selected', {
      detail: { nodeId }
    }));
  }

  _onPointerMove(event) {
    if (!this._dragState) return;
    const point = this._toSvgPoint(event);
    this._model.moveNodePosition(this._dragState.nodeId, {
      x: Math.round(point.x - this._dragState.offsetX),
      y: Math.round(point.y - this._dragState.offsetY)
    });
  }

  _onPointerUp() {
    if (!this._dragState) return;
    const { nodeId, startZone } = this._dragState;
    this._dragState = null;
    const node = this._model.getNode(nodeId);
    const zone = this._zoneAt(node.position);
    if (zone && zone.id !== startZone) {
      this._model.moveNodeToZone(nodeId, zone.id);
      this.dispatchEvent(new CustomEvent('node-zone-changed', {
        detail: { nodeId, zoneId: zone.id }
      }));
    } else {
      this.render();
    }
  }

  _zoneAt(position) {
    const centerX = position.x + NODE_SIZE.width / 2;
    const centerY = position.y + NODE_SIZE.height / 2;
    return this._model.zones.find((zone) => {
      const { x, y, width, height } = zone.bounds;
      return centerX >= x && centerX <= x + width &&
             centerY >= y && centerY <= y + height;
    }) ?? null;
  }

  _toSvgPoint(event) {
    const rect = this._surface.getBoundingClientRect();
    const viewBox = this._surface.viewBox.baseVal;
    return {
      x: ((event.clientX - rect.left) / rect.width) * viewBox.width,
      y: ((event.clientY - rect.top) / rect.height) * viewBox.height
    };
  }
}

export { NODE_SIZE, NODE_META, DIRECTION_MARKER, svgElement };
