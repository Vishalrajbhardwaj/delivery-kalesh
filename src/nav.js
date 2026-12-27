// Road-graph pathfinding with line-of-sight shortcuts.
import { ROADS, BLOCKS } from './config.js';

export function segmentHitsBox(ax, az, bx, bz, b, pad) {
  const x0 = b.x0 - pad, x1 = b.x1 + pad, z0 = b.z0 - pad, z1 = b.z1 + pad;
  const inside = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
  // If an end is already hugging this box, test against the bare box instead.
  if (pad > 0 && (inside(ax, az) || inside(bx, bz))) return segmentHitsBox(ax, az, bx, bz, b, 0);
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dz = bz - az;
  for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dz, az - z0], [dz, z1 - az]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return true;
}

export class Nav {
  constructor(boxes) {
    this.boxes = boxes;
    const lines = [...ROADS, ...BLOCKS].sort((a, b) => a - b);
    this.nodes = [];
    for (const x of lines) for (const z of lines)
      if (ROADS.includes(x) || ROADS.includes(z)) this.nodes.push({ x, z, adj: [] });
    this.nodes.forEach((a, i) => this.nodes.forEach((b, j) => {
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (i !== j && d <= 28 && (a.x === b.x || a.z === b.z) && this.clear(a.x, a.z, b.x, b.z))
        a.adj.push([j, d]);
    }));
  }

  clear(ax, az, bx, bz, pad = 1.5) {
    for (const b of this.boxes) if (segmentHitsBox(ax, az, bx, bz, b, pad)) return false;
    return true;
  }

  // Returns a list of {x,z} waypoints ending at the target.
  path(ax, az, bx, bz) {
    const goal = { x: bx, z: bz };
    if (this.clear(ax, az, bx, bz)) return [goal];
    const visible = (px, pz) => {
      const near = this.nodes.map((n, i) => [i, Math.hypot(n.x - px, n.z - pz)]).sort((a, b) => a[1] - b[1]);
      const seen = near.filter(([i]) => this.clear(px, pz, this.nodes[i].x, this.nodes[i].z)).slice(0, 4);
      return seen.length ? seen : near.slice(0, 1);
    };
    const exits = new Map(visible(bx, bz));
    const cost = new Array(this.nodes.length).fill(Infinity);
    const prev = new Array(this.nodes.length).fill(-1);
    const open = new Set();
    for (const [i, d] of visible(ax, az)) { cost[i] = d; open.add(i); }
    let best = -1, bestCost = Infinity;
    while (open.size) {
      let cur = -1;
      for (const i of open) if (cur < 0 || cost[i] < cost[cur]) cur = i;
      open.delete(cur);
      if (cost[cur] >= bestCost) break;
      if (exits.has(cur) && cost[cur] + exits.get(cur) < bestCost) { best = cur; bestCost = cost[cur] + exits.get(cur); }
      for (const [j, d] of this.nodes[cur].adj)
        if (cost[cur] + d < cost[j]) { cost[j] = cost[cur] + d; prev[j] = cur; open.add(j); }
    }
    const out = [goal];
    for (let i = best; i >= 0; i = prev[i]) out.unshift({ x: this.nodes[i].x, z: this.nodes[i].z });
    return out;
  }
}
