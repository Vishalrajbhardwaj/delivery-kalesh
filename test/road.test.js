// With road lock on, a player mashing random controls must never leave the road.
import assert from 'node:assert';
import { Game } from '../src/sim.js';
import { ROUTES, ROADS } from '../src/config.js';

const off = (o) => Math.min(...ROADS.map((l) => Math.abs(o.x - l))) > 6.01 && Math.min(...ROADS.map((l) => Math.abs(o.z - l))) > 6.01;
for (const route of ROUTES) {
  const g = new Game({ route, seed: 11, roadLock: true });
  const inp = g.riders[0].input;
  for (let step = 0; step < 60 * 60 && !g.over; step++) {
    if (step % 30 === 0) Object.assign(inp, { throttle: Math.random() < 0.85 ? 1 : -1, steer: Math.floor(Math.random() * 3) - 1, drift: Math.random() < 0.2 });
    g.update(1 / 60);
    assert(!off(g.riders[0]), `${route.id}: player left the road`);
    if (g.parcel.carrier === null) assert(!off(g.parcel), `${route.id}: parcel off road`);
  }
}
console.log('road lock PASS');
