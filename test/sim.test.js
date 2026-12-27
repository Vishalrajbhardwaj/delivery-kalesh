// Plays full matches headlessly: six bots (the player slot is bot-driven too).
import assert from 'node:assert';
import { Game } from '../src/sim.js';
import { ROUTES } from '../src/config.js';

const N = Number(process.env.N || 3);
const winners = {};
for (const mode of ['race', 'deathmatch']) {
  for (const route of ROUTES) {
    const rows = [];
    for (let seed = 1; seed <= N; seed++) {
      const g = new Game({ route, mode, seed: seed * 7919, autoPlayer: true, roadLock: !!process.env.LOCK, rain: !!process.env.RAIN, level: process.env.LEVEL || 'normal', target: Number(process.env.TARGET || 1) });
      const count = { pickup: 0, drop: 0, punch: 0, snatch: 0, accident: 0, police: 0, challan: 0 };
      const still = g.riders.map(() => ({ x: 0, z: 0, worst: 0, run: 0 }));
      let firstPick = null;
      for (let step = 0; step < 60 * 320 && !g.over; step++) {
        g.update(1 / 60);
        for (const e of g.events.splice(0)) {
          if (e.type in count) count[e.type]++;
          if (e.type === 'pickup') firstPick ??= g.time;
        }
        if (step % 60 === 0 && g.countdown <= 0) g.riders.forEach((r, i) => {
          const s = still[i];
          s.run = Math.hypot(r.x - s.x, r.z - s.z) < 2 ? s.run + 1 : 0;
          s.worst = Math.max(s.worst, s.run); s.x = r.x; s.z = r.z;
        });
      }
      assert(g.over, `${route.id} ${mode} never ended`);
      assert(count.pickup > 0, `${route.id} ${mode}: nobody reached the parcel`);
      if (g.result.winner !== null) {
        const w = g.riders[g.result.winner].name;
        winners[w] = (winners[w] || 0) + 1;
      }
      rows.push({ t: g.result.time.toFixed(0), why: g.result.reason[0], first: firstPick.toFixed(0),
        drops: count.drop, sn: count.snatch, acc: count.accident, cop: `${count.challan}/${count.police}`, stuck: Math.max(...still.map((s) => s.worst)) });
    }
    console.log(mode.padEnd(10), route.id.padEnd(8),
      rows.map((r) => `${r.t}s/${r.why} first=${r.first} drops=${r.drops} snatch=${r.sn} acc=${r.acc} cop=${r.cop} stuck=${r.stuck}`).join(' | '));
  }
}
console.log('winners', winners);
console.log('PASS');
