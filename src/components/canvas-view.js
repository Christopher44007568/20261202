// SVG 标记字符串构建器：把模型状态渲染为原生 SVG（无框架依赖）。
import { layoutGraph, rectBorderPoint, edgeCurve, findForks } from '../engine.js';

export const NODE_W = 138;
export const NODE_H = 62;
export const LABEL_H = 19;

export function textWidth(text) {
  let width = 0;
  for (const ch of String(text)) {
    width += /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 11.5 : 6.6;
  }
  return width;
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncate(text, maxWidth) {
  const str = String(text);
  if (textWidth(str) <= maxWidth) return str;
  let out = '';
  for (const ch of str) {
    if (textWidth(out + ch + '…') > maxWidth) break;
    out += ch;
  }
  return `${out}…`;
}

function markerDefs() {
  const markers = [
    ['mg-arrow-up', '#4f46e5'],
    ['mg-arrow-rb', '#0d9488'],
    ['mg-arrow-active', '#f59e0b'],
    ['mg-arrow-selected', '#7c3aed'],
    ['mg-arrow-danger', '#dc2626']
  ];
  return `<defs>${markers
    .map(
      ([id, color]) =>
        `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${color}"></path></marker>`
    )
    .join('')}</defs>`;
}

function effectivePosition(layout, overrides, id) {
  const override = overrides.get(id);
  if (override) return { x: override.cx - NODE_W / 2, y: override.cy - NODE_H / 2 };
  return layout.positions[id] || { x: 0, y: 0 };
}

function centerOf(pos) {
  return { x: pos.x + NODE_W / 2, y: pos.y + NODE_H / 2 };
}

function edgeEndpointPair(fromId, toId, positions) {
  const fromPos = positions[fromId];
  const toPos = positions[toId];
  if (!fromPos || !toPos) return null;
  const fromCenter = centerOf(fromPos);
  const toCenter = centerOf(toPos);
  const start = rectBorderPoint(fromPos, NODE_W, NODE_H, toCenter.x, toCenter.y);
  const end = rectBorderPoint(toPos, NODE_W, NODE_H, fromCenter.x, fromCenter.y);
  return { start, end };
}

// 标签防重叠：先按脚本方向给初始上下偏移，再用迭代分离相交的标签盒，
// 并把标签推离节点矩形。返回 key -> {x,y}（标签中心）。
export function resolveLabelPositions(items, nodeRects = []) {
  const boxes = items.map((item) => ({
    key: item.key,
    x: item.x,
    y: item.y,
    w: item.w,
    h: LABEL_H,
    minY: item.minY ?? -Infinity,
    maxY: item.maxY ?? Infinity
  }));
  for (let iteration = 0; iteration < 24; iteration += 1) {
    let moved = false;
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        const overlapX = (a.w + b.w) / 2 + 8 - Math.abs(a.x - b.x);
        const overlapY = (a.h + b.h) / 2 + 5 - Math.abs(a.y - b.y);
        if (overlapX > 0 && overlapY > 0) {
          const push = overlapY / 2 + 0.6;
          if (a.y <= b.y) {
            a.y -= push;
            b.y += push;
          } else {
            a.y += push;
            b.y -= push;
          }
          a.y = Math.max(a.minY, Math.min(a.maxY, a.y));
          b.y = Math.max(b.minY, Math.min(b.maxY, b.y));
          moved = true;
        }
      }
      for (const rect of nodeRects) {
        const box = boxes[i];
        const overlapX = (box.w + rect.w) / 2 + 6 - Math.abs(box.x - (rect.x + rect.w / 2));
        const overlapY = (box.h + rect.h) / 2 + 4 - Math.abs(box.y - (rect.y + rect.h / 2));
        if (overlapX > 0 && overlapY > 0) {
          const above = rect.y - box.h / 2 - 5;
          const below = rect.y + rect.h + box.h / 2 + 5;
          box.y = Math.abs(box.y - above) < Math.abs(box.y - below) ? above : below;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return new Map(boxes.map((box) => [box.key, { x: box.x, y: box.y }]));
}

function renderEdge(edge, positions, state, labelPos) {
  const pair = edgeEndpointPair(edge.from, edge.to, positions);
  if (!pair) return '';
  const { start, end } = pair;
  const curve = edgeCurve(start, end, edge.kind);
  const d = curve.d;
  const isSelected = state.selected?.kind === 'edge' && state.selected.id === edge.id;
  const isActive = state.highlight?.edgeIds?.includes(edge.id);
  const classes = ['mg-edge-group', `mg-edge-${edge.kind}`];
  if (isSelected) classes.push('is-selected');
  if (isActive) classes.push('is-active');
  const marker = isActive
    ? 'url(#mg-arrow-active)'
    : isSelected
      ? 'url(#mg-arrow-selected)'
      : edge.kind === 'rollback'
        ? 'url(#mg-arrow-rb)'
        : 'url(#mg-arrow-up)';

  const anchorX = curve.midX;
  const anchorY = curve.midY + (edge.kind === 'rollback' ? 12 : -14);
  const label = labelPos || { x: anchorX, y: anchorY };
  const kindGlyph = edge.kind === 'rollback' ? '↩' : '↑';
  const labelText = truncate(edge.name, 118);
  const displayText = `${kindGlyph} ${labelText}`;
  const pillW = Math.max(64, textWidth(displayText) + 14);
  const pillH = 18;
  return `
    <g class="${classes.join(' ')}" data-edge-id="${escapeXml(edge.id)}">
      <title>${escapeXml(edge.name)}（${edge.kind === 'rollback' ? '回滚' : '升级'}脚本）：${escapeXml(edge.from)} → ${escapeXml(edge.to)}</title>
      <path class="mg-edge-path mg-edge-${edge.kind}" d="${d}" marker-end="${marker}"></path>
      <path class="mg-edge-hit" d="${d}"></path>
      <g class="mg-edge-label" transform="translate(${label.x.toFixed(1)},${label.y.toFixed(1)})">
        <rect class="mg-edge-label-rect" x="${(-pillW / 2).toFixed(1)}" y="${(-pillH / 2).toFixed(1)}" width="${pillW.toFixed(1)}" height="${pillH}" rx="5"></rect>
        <text class="mg-edge-label-text" y="3.5">${escapeXml(displayText)}</text>
      </g>
    </g>`;
}

function renderBreakpointGhost(bp, positions, bpLabelPos) {
  if (!bp) return '';
  const pair = edgeEndpointPair(bp.from, bp.to, positions);
  if (!pair) return '';
  const { start, end } = pair;
  const curve = edgeCurve(start, end, 'upgrade');
  const d = curve.d;
  const midX = curve.midX;
  const midY = curve.midY;
  const label = `断点 ${bp.fromLabel} → ${bp.toLabel}`;
  const display = `⚠ ${label}`;
  const pillW = textWidth(display) + 26;
  const labelPos = bpLabelPos || { x: midX, y: midY - 38 };
  return `
    <g class="mg-edge-group mg-edge-ghost" data-breakpoint-edge="${escapeXml(bp.from)}->${escapeXml(bp.to)}">
      <title>精确断点：缺少 ${bp.fromLabel} → ${bp.toLabel} 的${bp.expectedKind === 'rollback' ? '回滚' : '升级'}脚本</title>
      <path class="mg-edge-path" d="${d}" marker-end="url(#mg-arrow-danger)"></path>
      <g transform="translate(${labelPos.x.toFixed(1)},${labelPos.y.toFixed(1)})">
        <rect class="mg-bp-pill-rect" x="${(-pillW / 2).toFixed(1)}" y="-11" width="${pillW.toFixed(1)}" height="22" rx="11"></rect>
        <text class="mg-bp-pill-text" y="4">${escapeXml(display)}</text>
      </g>
      <g transform="translate(${midX.toFixed(1)},${midY.toFixed(1)})">
        <circle r="11" fill="#dc2626" stroke="#fff" stroke-width="2"></circle>
        <text class="mg-bp-warn" y="5">!</text>
      </g>
    </g>`;
}

function renderNode(version, pos, ctx) {
  const { state, plan, forkNodeIds } = ctx;
  const classes = ['mg-node'];
  if (state.selected?.kind === 'node' && state.selected.id === version.id) classes.push('is-selected');
  if (state.highlight?.nodeIds?.includes(version.id)) classes.push('is-active');
  const bp = plan.diag?.breakpoint;
  if (bp?.from === version.id) classes.push('is-break-from');
  if (bp?.to === version.id) classes.push('is-break-to');
  const cx = pos.x + NODE_W / 2;
  const tags = [];
  if (plan.startId === version.id) tags.push({ text: '起点', fill: '#4f46e5', x: pos.x + NODE_W - 46 });
  if (plan.targetId === version.id) tags.push({ text: '目标', fill: '#dc2626', x: pos.x + NODE_W - 46 });
  if (forkNodeIds.has(version.id)) tags.push({ text: '分叉', fill: '#d97706', x: pos.x + 8 });
  const tagMarkup = tags
    .map(
      (tag) =>
        `<g transform="translate(${tag.x},${pos.y - 10})">
          <rect width="40" height="18" rx="9" fill="${tag.fill}"></rect>
          <text class="mg-node-tag" y="13" fill="#fff">${tag.text}</text>
        </g>`
    )
    .join('');
  return `
    <g class="${classes.join(' ')}" data-node-id="${escapeXml(version.id)}" transform="translate(0,0)">
      <title>${escapeXml(version.label)}${version.note ? `：${escapeXml(version.note)}` : ''}（seq ${version.seq ?? '自动'}）</title>
      <rect class="mg-node-rect" x="${pos.x}" y="${pos.y}" width="${NODE_W}" height="${NODE_H}" rx="13"></rect>
      <text class="mg-node-label" x="${cx}" y="${pos.y + 27}">${escapeXml(version.label)}</text>
      <text class="mg-node-sub" x="${cx}" y="${pos.y + 47}">seq ${escapeXml(String(version.seq ?? '—'))} · ${escapeXml(version.id)}</text>
      ${tagMarkup}
    </g>`;
}

export function buildSvgMarkup({ model, view, overrides }) {
  const state = model.state;
  const { versions, scripts, mainLine } = state;
  const layout = layoutGraph(versions, scripts, {
    nodeW: NODE_W,
    nodeH: NODE_H,
    colGap: 66,
    rowGap: 84,
    marginX: 54,
    marginY: 54,
    mainLine
  });
  const positions = {};
  for (const id of Object.keys(layout.positions)) {
    positions[id] = effectivePosition(layout, overrides, id);
  }
  const plan = model.getPlan();
  const { forks } = findForks(versions, scripts);
  const forkNodeIds = new Set(forks.map((fork) => fork.nodeId));

  // 计算所有边标签的初始锚点与尺寸，做防重叠布局。
  const labelItems = [];
  for (const edge of scripts) {
    const pair = edgeEndpointPair(edge.from, edge.to, positions);
    if (!pair) continue;
    const curve = edgeCurve(pair.start, pair.end, edge.kind);
    const anchorX = curve.midX;
    const anchorY = curve.midY + (edge.kind === 'rollback' ? 12 : -14);
    const kindGlyph = edge.kind === 'rollback' ? '↩' : '↑';
    const labelText = truncate(edge.name, 118);
    const displayText = `${kindGlyph} ${labelText}`;
    labelItems.push({ key: edge.id, x: anchorX, y: anchorY, w: Math.max(64, textWidth(displayText) + 14) });
  }
  const bp = plan.diag?.breakpoint;
  if (bp) {
    const pair = edgeEndpointPair(bp.from, bp.to, positions);
    if (pair) {
      const curve = edgeCurve(pair.start, pair.end, 'upgrade');
      const midX = curve.midX;
      const midY = curve.midY;
      const display = `⚠ 断点 ${bp.fromLabel} → ${bp.toLabel}`;
      labelItems.push({ key: '__bp__', x: midX, y: midY - 40, w: textWidth(display) + 26, h: 22 });
    }
  }
  const nodeRects = versions.map((version) => ({ ...positions[version.id], w: NODE_W, h: NODE_H })).filter((rect) => rect.x !== undefined);
  const labelPositions = resolveLabelPositions(labelItems, nodeRects);

  const edgesMarkup = scripts
    .map((edge) => renderEdge(edge, positions, state, labelPositions.get(edge.id)))
    .join('');
  const ghostMarkup = renderBreakpointGhost(bp, positions, labelPositions.get('__bp__'));
  const nodesMarkup = versions
    .map((version) => renderNode(version, positions[version.id] || { x: 0, y: 0 }, { state, plan, forkNodeIds }))
    .join('');

  return {
    markup: `${markerDefs()}
      <g data-viewport transform="translate(${view.x.toFixed(2)},${view.y.toFixed(2)}) scale(${view.k.toFixed(4)})">
        <g data-edges>${edgesMarkup}</g>
        ${ghostMarkup}
        <g data-nodes>${nodesMarkup}</g>
      </g>`,
    layout,
    positions,
    plan
  };
}
