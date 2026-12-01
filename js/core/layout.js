(function (root) {
  'use strict';
  root.TDG = root.TDG || {};
  const TDG = root.TDG;
  const util = TDG.util;

  /**
   * Force-directed layout tuned for fixed-size SVG card nodes.
   * Init groups tokens by category into compact wrapped clusters; the
   * simulation adds repulsion, edge springs, centering and AABB collision
   * so cards never overlap. Warm starts preserve positions after edits.
   */
  TDG.layout = {
    CARD_W: 178,
    CARD_H: 50,
    CARD_HW: 86,
    CARD_HH: 23,

    initialPositions(nodes) {
      const catOrder = { alias: 0, font: 1, color: 2, spacing: 3 };
      const baseX = { alias: 0, font: 330, color: 660, spacing: 990 };
      const groups = new Map();
      for (const n of nodes) {
        const cat = n.category || 'missing';
        if (!groups.has(cat)) groups.set(cat, []);
        groups.get(cat).push(n);
      }
      const ROW_H = 62;
      const WRAP = 8;
      const SUB_DX = 200;
      const pos = new Map();
      for (const [cat, list] of groups) {
        list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        const bx = baseX[cat] != null ? baseX[cat] : 1320;
        list.forEach((n, i) => {
          const sub = Math.floor(i / WRAP);
          const row = i % WRAP;
          pos.set(n.id, {
            x: bx + sub * SUB_DX + (util.hash01(n.id + ':x') - 0.5) * 12,
            y: row * ROW_H + (util.hash01(n.id + ':y') - 0.5) * 10
          });
        });
      }
      // Center the initial cloud on the origin.
      let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
      for (const p of pos.values()) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      for (const p of pos.values()) { p.x -= cx; p.y -= cy; }
      return pos;
    },

    _separateAABB(pos, nodes, iterations, strength) {
      const hw = TDG.layout.CARD_HW + 7;
      const hh = TDG.layout.CARD_HH + 7;
      for (let k = 0; k < iterations; k++) {
        for (let i = 0; i < nodes.length; i++) {
          const pa = pos.get(nodes[i].id);
          for (let j = i + 1; j < nodes.length; j++) {
            const pb = pos.get(nodes[j].id);
            const dx = pa.x - pb.x;
            const dy = pa.y - pb.y;
            const ox = hw * 2 - Math.abs(dx);
            const oy = hh * 2 - Math.abs(dy);
            if (ox > 0 && oy > 0) {
              if (ox < oy) {
                const push = ox * 0.5 * strength;
                const sx = dx >= 0 ? 1 : -1;
                pa.x += sx * push; pb.x -= sx * push;
              } else {
                const push = oy * 0.5 * strength;
                const sy = dy >= 0 ? 1 : -1;
                pa.y += sy * push; pb.y -= sy * push;
              }
            }
          }
        }
      }
    },

    compute(nodes, edges, previous, options) {
      const opts = options || {};
      const warm = !!previous && previous.size > 0;
      let pos;
      if (warm) {
        pos = new Map();
        for (const n of nodes) {
          const p = previous.get(n.id);
          pos.set(n.id, p ? { x: p.x, y: p.y } : { x: (util.hash01(n.id) - 0.5) * 500, y: (util.hash01(n.id + 'y') - 0.5) * 500 });
        }
      } else {
        pos = TDG.layout.initialPositions(nodes);
      }

      const vel = new Map();
      for (const n of nodes) vel.set(n.id, { x: 0, y: 0 });
      const byId = new Map(nodes.map((n) => [n.id, n]));
      const ticks = opts.ticks || (warm ? 130 : 360);
      const restLength = opts.restLength || 150;
      const layerSlots = TDG.layout.initialPositions(nodes);

      for (let t = 0; t < ticks; t++) {
        const alpha = 1 - t / ticks;

        for (let i = 0; i < nodes.length; i++) {
          const a = nodes[i];
          const pa = pos.get(a.id);
          const va = vel.get(a.id);
          for (let j = i + 1; j < nodes.length; j++) {
            const b = nodes[j];
            const pb = pos.get(b.id);
            let dx = pa.x - pb.x;
            let dy = pa.y - pb.y;
            let d2 = dx * dx + dy * dy;
            if (d2 < 0.01) {
              dx = util.hash01(a.id + b.id) - 0.5;
              dy = util.hash01(b.id + a.id) - 0.5;
              d2 = dx * dx + dy * dy + 0.01;
            }
            const d = Math.sqrt(d2);
            const force = (warm ? 700 : 1900) / d2 * (0.3 + alpha * 0.7);
            const fx = (dx / d) * force;
            const fy = (dy / d) * force;
            va.x += fx; va.y += fy;
            const vb = vel.get(b.id);
            vb.x -= fx; vb.y -= fy;
          }
        }

        for (const e of edges) {
          if (!byId.has(e.from) || !byId.has(e.to)) continue;
          const pa = pos.get(e.from);
          const pb = pos.get(e.to);
          const dx = pb.x - pa.x;
          const dy = pb.y - pa.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
          const force = (d - restLength) * 0.02 * (0.4 + alpha * 0.6);
          const fx = (dx / d) * force;
          const fy = (dy / d) * force;
          vel.get(e.from).x += fx; vel.get(e.from).y += fy;
          vel.get(e.to).x -= fx; vel.get(e.to).y -= fy;
        }

        // Weak pull toward category-cluster slots keeps the graph organized.
        const pullStrength = (warm ? 0.004 : 0.01) * alpha;
        for (const n of nodes) {
          const p = pos.get(n.id);
          const q = layerSlots.get(n.id);
          const v = vel.get(n.id);
          v.x += (q.x - p.x) * pullStrength;
          v.y += (q.y - p.y) * pullStrength;
          v.x += -p.x * 0.0035 * alpha;
          v.y += -p.y * 0.0035 * alpha;
          v.x *= 0.82; v.y *= 0.82;
          const speed = Math.sqrt(v.x * v.x + v.y * v.y);
          const maxSpeed = 13;
          if (speed > maxSpeed) { v.x = (v.x / speed) * maxSpeed; v.y = (v.y / speed) * maxSpeed; }
          p.x += v.x; p.y += v.y;
        }

        TDG.layout._separateAABB(pos, nodes, 1, 0.5);
      }

      TDG.layout._separateAABB(pos, nodes, 24, 1);
      return pos;
    },

    rectEdgePoint(cx, cy, tx, ty, halfW, halfH) {
      const dx = tx - cx;
      const dy = ty - cy;
      if (dx === 0 && dy === 0) return { x: cx, y: cy };
      const scaleX = dx === 0 ? Infinity : halfW / Math.abs(dx);
      const scaleY = dy === 0 ? Infinity : halfH / Math.abs(dy);
      const s = Math.min(scaleX, scaleY);
      return { x: cx + dx * s, y: cy + dy * s };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
