import { childIdsOf } from './model.js';

export const CARD_WIDTH = 250;
export const CONDITION_ROW = 46;
export const CARD_PADDING = 26;
export const COL_GAP = 118;
export const ROW_GAP = 34;

function branchCount(node) {
  if (node.type !== 'condition') return 1;
  return node.branches.length + 1;
}

function cardHeight(node) {
  if (node.type === 'leaf') return 118;
  const rows = node.branches.length + 1;
  return CARD_PADDING * 2 + 64 + rows * CONDITION_ROW;
}

function subtreeHeight(nodeId, model, placed) {
  if (placed.has(nodeId)) return 0;
  const node = model.nodes[nodeId];
  if (!node) return 0;
  if (node.type === 'leaf') return cardHeight(node);
  const children = childIdsOf(node).filter((id) => model.nodes[id]);
  if (children.length === 0) return cardHeight(node);
  const childTotal = children.reduce((sum, id, index) => {
    const part = subtreeHeight(id, model, placed) || 0;
    return sum + part + (index > 0 ? ROW_GAP : 0);
  }, 0);
  return Math.max(cardHeight(node), childTotal);
}

export function computeLayout(model) {
  const positions = {};
  const placed = new Set();

  const place = (nodeId, depth, top) => {
    const node = model.nodes[nodeId];
    if (!node || placed.has(nodeId)) return;
    placed.add(nodeId);
    const x = depth * (CARD_WIDTH + COL_GAP);
    const height = cardHeight(node);
    positions[nodeId] = { x, y: top, width: CARD_WIDTH, height };

    if (node.type !== 'condition') return;
    const children = childIdsOf(node).filter((id) => model.nodes[id]);
    if (children.length === 0) return;

    const heights = children.map((id) => subtreeHeight(id, model, new Set(placed)));
    const total =
      heights.reduce((sum, value) => sum + value, 0) + ROW_GAP * (children.length - 1);
    let cursor = top + Math.max(0, (height - total) / 2);
    children.forEach((childId, index) => {
      place(childId, depth + 1, cursor);
      cursor += heights[index] + ROW_GAP;
    });
  };

  if (model.rootId && model.nodes[model.rootId]) {
    place(model.rootId, 0, 40);
  }

  const orphans = Object.keys(model.nodes).filter((id) => !placed.has(id));
  if (orphans.length > 0) {
    const maxDepth =
      Object.values(positions).reduce((max, pos) => Math.max(max, pos.x), 0) /
        (CARD_WIDTH + COL_GAP) || 0;
    let top = 40;
    orphans.forEach((id) => {
      place(id, maxDepth + 1, top);
      top += (positions[id]?.height || cardHeight(model.nodes[id])) + ROW_GAP;
    });
  }

  const edges = [];
  Object.values(model.nodes)
    .filter((node) => node.type === 'condition')
    .forEach((node) => {
      node.branches.forEach((branch, index) => {
        if (branch.childId && positions[branch.childId]) {
          edges.push({
            id: `${node.id}:${branch.id}`,
            from: node.id,
            to: branch.childId,
            branchId: branch.id,
            kind: 'branch',
            fromRow: index
          });
        }
      });
      if (node.defaultChildId && positions[node.defaultChildId]) {
        edges.push({
          id: `${node.id}:default`,
          from: node.id,
          to: node.defaultChildId,
          branchId: null,
          kind: 'default',
          fromRow: node.branches.length
        });
      }
    });

  const bounds = Object.values(positions).reduce(
    (acc, pos) => ({
      width: Math.max(acc.width, pos.x + pos.width),
      height: Math.max(acc.height, pos.y + pos.height)
    }),
    { width: 600, height: 400 }
  );

  return { positions, edges, bounds, cardHeight: cardHeight, cardWidth: CARD_WIDTH };
}

export function edgePath(layout, edge) {
  const from = layout.positions[edge.from];
  const to = layout.positions[edge.to];
  if (!from || !to) return '';
  const startY = from.y + CARD_PADDING + 64 + edge.fromRow * CONDITION_ROW + CONDITION_ROW / 2;
  const startX = from.x + from.width;
  const endX = to.x;
  const endY = to.y + to.height / 2;
  const bend = Math.max(48, (endX - startX) / 2);
  return `M ${startX} ${startY} C ${startX + bend} ${startY}, ${endX - bend} ${endY}, ${endX} ${endY}`;
}
