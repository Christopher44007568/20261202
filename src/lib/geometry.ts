import { NODE_HEIGHT, NODE_WIDTH, ROOT_HEIGHT, ROOT_WIDTH } from './types';
import type { DependencyNode } from './types';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function nodeBox(node: Pick<DependencyNode, 'kind' | 'x' | 'y'>): Box {
  const root = node.kind === 'root';
  return {
    x: node.x,
    y: node.y,
    width: root ? ROOT_WIDTH : NODE_WIDTH,
    height: root ? ROOT_HEIGHT : NODE_HEIGHT,
  };
}

export function edgePath(
  fromNode: Pick<DependencyNode, 'kind' | 'x' | 'y'>,
  toNode: Pick<DependencyNode, 'kind' | 'x' | 'y'>,
  lane = 0,
): string {
  const from = nodeBox(fromNode);
  const to = nodeBox(toNode);
  const laneOffset = (lane % 3) * 8;
  const startX = from.x + from.width;
  const startY = from.y + from.height / 2 + laneOffset;
  const endX = to.x;
  const endY = to.y + to.height / 2 + laneOffset;
  const forward = endX >= startX + 34;

  if (forward) {
    const distance = endX - startX;
    const control = Math.max(54, distance * 0.5);
    return `M ${startX} ${startY} C ${startX + control} ${startY}, ${endX - control} ${endY}, ${endX} ${endY}`;
  }

  const archY = Math.min(startY, endY) - 76 - laneOffset * 1.5;
  return `M ${startX} ${startY} C ${startX + 72} ${startY}, ${startX + 72} ${archY}, ${(startX + endX) / 2} ${archY} C ${endX - 72} ${archY}, ${endX - 72} ${endY}, ${endX} ${endY}`;
}

export function edgeMidpoint(
  fromNode: Pick<DependencyNode, 'kind' | 'x' | 'y'>,
  toNode: Pick<DependencyNode, 'kind' | 'x' | 'y'>,
): { x: number; y: number } {
  const from = nodeBox(fromNode);
  const to = nodeBox(toNode);
  const forward = to.x >= from.x + from.width + 34;
  if (forward) {
    return {
      x: (from.x + from.width + to.x) / 2,
      y: (from.y + from.height / 2 + to.y + to.height / 2) / 2,
    };
  }
  return {
    x: (from.x + from.width + to.x) / 2,
    y: Math.min(from.y, to.y) - 42,
  };
}

export function boundsForNodes(
  nodes: Pick<DependencyNode, 'kind' | 'x' | 'y'>[],
): Box {
  if (nodes.length === 0) return { x: 0, y: 0, width: 800, height: 500 };
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const node of nodes) {
    const box = nodeBox(node);
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.width);
    maxY = Math.max(maxY, box.y + box.height);
  }
  return { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}
