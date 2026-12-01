export const CARD = { width: 248, height: 152, gapY: 24 };
export const DEPT = { headerHeight: 52, paddingX: 18, paddingBottom: 20, gapX: 40 };
export const MARGIN = { top: 24, left: 28, right: 28, bottom: 40 };

export function computeLayout(data) {
  const groups = data.departments.map((dept) => ({
    ...dept,
    positions: data.positions.filter((p) => p.deptId === dept.id)
  }));

  const positionBoxes = new Map();
  let cursorX = MARGIN.left;
  const columns = groups.map((group) => {
    const columnWidth = CARD.width + DEPT.paddingX * 2;
    let cursorY = MARGIN.top + DEPT.headerHeight;
    const boxes = group.positions.map((pos) => {
      const box = {
        id: pos.id,
        x: cursorX + DEPT.paddingX,
        y: cursorY,
        width: CARD.width,
        height: CARD.height
      };
      positionBoxes.set(pos.id, box);
      cursorY += CARD.height + CARD.gapY;
      return box;
    });
    const column = {
      id: group.id,
      name: group.name,
      code: group.code,
      x: cursorX,
      y: MARGIN.top,
      width: columnWidth,
      height: DEPT.headerHeight + boxes.length * (CARD.height + CARD.gapY)
        - CARD.gapY + DEPT.paddingBottom
    };
    cursorX += columnWidth + DEPT.gapX;
    return column;
  });

  const width = cursorX - DEPT.gapX + MARGIN.right;
  const height = Math.max(...columns.map((c) => c.y + c.height)) + MARGIN.bottom;

  return { groups, columns, positionBoxes, width, height };
}

function anchor(box, side) {
  if (side === 'left') return { x: box.x, y: box.y + box.height / 2 };
  if (side === 'right') return { x: box.x + box.width, y: box.y + box.height / 2 };
  if (side === 'top') return { x: box.x + box.width / 2, y: box.y };
  return { x: box.x + box.width / 2, y: box.y + box.height };
}

export function reportEdgePath(fromBox, toBox) {
  const sameColumn = Math.abs((fromBox.x) - (toBox.x)) < 1;
  if (sameColumn) {
    const start = anchor(fromBox, 'top');
    const end = anchor(toBox, 'bottom');
    const mid = (start.y + end.y) / 2;
    return `M ${start.x} ${start.y} C ${start.x} ${mid}, ${end.x} ${mid}, ${end.x} ${end.y}`;
  }
  const sourceLeft = fromBox.x > toBox.x;
  const start = anchor(fromBox, sourceLeft ? 'left' : 'right');
  const end = anchor(toBox, sourceLeft ? 'right' : 'left');
  const bend = Math.max(40, Math.abs(start.x - end.x) / 2);
  const c1x = sourceLeft ? start.x - bend : start.x + bend;
  const c2x = sourceLeft ? end.x + bend : end.x - bend;
  return `M ${start.x} ${start.y} C ${c1x} ${start.y}, ${c2x} ${end.y}, ${end.x} ${end.y}`;
}

export function delegationEdgePath(fromBox, toBox, lane = 0) {
  const sourceLeft = fromBox.x >= toBox.x;
  const start = anchor(fromBox, sourceLeft ? 'left' : 'right');
  const end = anchor(toBox, sourceLeft ? 'right' : 'left');
  const offset = lane * 14;
  const bend = Math.max(48, Math.abs(start.x - end.x) / 2 + offset);
  const c1x = sourceLeft ? start.x - bend : start.x + bend;
  const c2x = sourceLeft ? end.x + bend : end.x - bend;
  return `M ${start.x} ${start.y - offset} C ${c1x} ${start.y - offset - 18}, ${c2x} ${end.y - offset - 18}, ${end.x} ${end.y - offset}`;
}
