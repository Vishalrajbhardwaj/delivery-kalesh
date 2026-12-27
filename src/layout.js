// Pure data: where every solid thing is. Shared by the simulation and the renderer.
import { ROADS, BLOCKS, BOUND } from './config.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function buildLayout(route) {
  const rand = rng([...route.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const boxes = [], trees = [], stalls = [], lamps = [], blocks = [], dividers = [];
  const solid = (x, z, w, d, h) => boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h });
  const tree = (x, z, kind) => { trees.push({ x, z, kind, s: 0.85 + rand() * 0.4 }); solid(x, z, 1.2, 1.2, 4); };
  const stall = (x, z, ry, kind) => { stalls.push({ x, z, ry, kind }); solid(x, z, ry ? 1.6 : 3, ry ? 3 : 1.6, 2.5); };

  route.blocks.forEach((type, i) => {
    const cx = BLOCKS[i % 3], cz = BLOCKS[Math.floor(i / 3)];
    blocks.push({ cx, cz, type });
    if (type === 'shops' || type === 'market' || type === 'flower' || type === 'tech') {
      solid(cx, cz, 34, 34, type === 'tech' ? 22 : 7);
      const n = type === 'shops' || type === 'tech' ? 1 : 3;
      for (let k = 0; k < n; k++) {
        const o = -11 + k * 11 + (n === 1 ? 11 + (rand() - 0.5) * 16 : 0);
        const kind = type === 'flower' ? 'flower' : type === 'market' ? 'veg' : 'chai';
        const side = n === 1 ? Math.floor(rand() * 4) : k;
        stall(cx + o, cz - 18.3, 0, kind);
        if (n > 1) stall(cx - o, cz + 18.3, 0, kind);
        else if (side < 2) stall(cx + 18.3, cz + o, 1, 'chai');
      }
    } else if (type === 'museum') {
      solid(cx, cz, 28, 22, 10);
      for (const sx of [-16, 16]) for (const sz of [-16, 16]) tree(cx + sx, cz + sz, 'pine');
    } else if (type === 'lake') {
      solid(cx, cz, 30, 30, 1);
      for (const sx of [-18, 0, 18]) for (const sz of [-18, 0, 18]) if (sx || sz) tree(cx + sx, cz + sz, 'round');
    } else { // park and orchard are open: riders can cut through them
      const step = type === 'orchard' ? 12 : 14;
      for (let x = -step; x <= step; x += step)
        for (let z = -step; z <= step; z += step)
          if (type === 'orchard' || rand() > 0.3) tree(cx + x, cz + z, type === 'orchard' ? 'mango' : 'round');
      if (type === 'park') stall(cx + 6, cz + 6, 0, 'chai');
    }
    for (const sx of [-19.3, 19.3]) for (const sz of [-19.3, 19.3]) {
      lamps.push({ x: cx + sx, z: cz + sz });
      solid(cx + sx, cz + sz, 0.5, 0.5, 6);
    }
  });

  // Low medians: you can drive over them, with a bump.
  for (const line of [ROADS[1], ROADS[2]])
    for (const c of BLOCKS) {
      dividers.push({ x: line, z: c, w: 0.8, d: 16 });
      dividers.push({ x: c, z: line, w: 16, d: 0.8 });
    }

  const t = 10;
  solid(0, -BOUND - t / 2, BOUND * 2 + t * 2, t, 3);
  solid(0, BOUND + t / 2, BOUND * 2 + t * 2, t, 3);
  solid(-BOUND - t / 2, 0, t, BOUND * 2, 3);
  solid(BOUND + t / 2, 0, t, BOUND * 2, 3);

  return { boxes, trees, stalls, lamps, blocks, dividers };
}
