// Game rules and physics. No DOM, no Three.js, so it can be tested in Node.
import { ROADS, ROAD_HALF, BOUND, RACE_LIMIT, DM_TIME, GHOST_TIME, GHOST_COOLDOWN, BOTS, BRANDS } from './config.js';
import { buildLayout } from './layout.js';
import { Nav } from './nav.js';
import { createBrain, think } from './ai.js';

const RADIUS = 1.1;
const PICK_RADIUS = 3.2;
export const DROP_RADIUS = 5.5;
export const PUNCH_RANGE = 4.4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const blankInput = () => ({ throttle: 0, steer: 0, drift: false, brake: false, punch: false, punchHeld: false, power: false, snatch: false, horn: false });
export const SNATCH_RANGE = 5.2;
export const SNATCH_COOLDOWN = 6;
export const LEVELS = { easy: { speed: 0.86, aggr: 0.6 }, normal: { speed: 1, aggr: 1 }, hard: { speed: 1.07, aggr: 1.2 } };

function loopPoint(v) {
  const w = v.x1 - v.x0, d = v.z1 - v.z0, total = 2 * (w + d);
  let s = ((v.s % total) + total) % total;
  let x, z, dx = 0, dz = 0;
  if (s < w) { x = v.x0 + s; z = v.z0; dx = 1; }
  else if (s < w + d) { x = v.x1; z = v.z0 + (s - w); dz = 1; }
  else if (s < 2 * w + d) { x = v.x1 - (s - w - d); z = v.z1; dx = -1; }
  else { x = v.x0; z = v.z1 - (s - 2 * w - d); dz = -1; }
  return { x, z, h: Math.atan2(dx * v.dir, dz * v.dir) };
}

export class Game {
  constructor({ route, mode = 'race', playerName = 'Raju', brand = 0, seed = Date.now(), autoPlayer = false, level = 'normal', target = 1,
                rain = false, police = true, upgrades = {}, roadLock = false }) {
    this.roadLock = roadLock;
    let s = seed >>> 0 || 1;
    this.rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    this.route = route;
    this.mode = mode;
    this.level = LEVELS[level];
    this.rain = rain;
    this.police = police ? { x: 0, z: 0, h: 0, active: false, wait: 8, left: 0, path: null, repath: 0 } : null;
    this.target = target;
    this.limit = target > 1 ? RACE_LIMIT + 120 : RACE_LIMIT;
    this.layout = buildLayout(route);
    this.nav = new Nav(this.layout.boxes);
    this.drop = { x: route.drop[0], z: route.drop[1] };
    const pick = route.pickups[Math.floor(this.rand() * route.pickups.length)];
    this.pickup = { x: pick[0], z: pick[1] };
    this.parcel = { x: pick[0], z: pick[1], vx: 0, vz: 0, carrier: null };
    this.time = 0;
    this.countdown = 3;
    this.over = false;
    this.result = null;
    this.events = [];
    this.vehicles = this.makeTraffic();
    this.riders = this.makeRiders(playerName, brand, autoPlayer);
    this.makeHazards();
    const up = { engine: 0, grip: 0, armor: 0, ...upgrades };
    const me = this.riders[0];
    me.maxSpeed *= 1 + 0.025 * up.engine;
    me.gripUp = 1 + 0.2 * up.grip;
    me.armor = up.armor;
  }

  makeTraffic() {
    const list = [];
    for (const [a, b, c, d, dir, count] of this.route.traffic) {
      const o = 3.6 * dir;
      for (let i = 0; i < count; i++) {
        const v = { x0: ROADS[a] - o, x1: ROADS[b] + o, z0: ROADS[c] - o, z1: ROADS[d] + o, dir,
          speed: 8 + this.rand() * 4, kind: this.rand() < 0.65 ? 'auto' : this.rand() < 0.7 ? 'car' : 'bus' };
        v.s = ((i + this.rand() * 0.5) / count) * 2 * (v.x1 - v.x0 + v.z1 - v.z0);
        Object.assign(v, loopPoint(v));
        list.push(v);
      }
    }
    return list;
  }

  // Spawn riders about the same road distance from the parcel, spread apart.
  makeRiders(playerName, brand, autoPlayer) {
    const spots = [];
    for (const n of this.nav.nodes) {
      const path = this.nav.path(n.x, n.z, this.pickup.x, this.pickup.z);
      let len = 0, prev = n;
      for (const p of path) { len += Math.hypot(p.x - prev.x, p.z - prev.z); prev = p; }
      spots.push({ n, len, path });
    }
    spots.sort((a, b) => Math.abs(a.len - 80) - Math.abs(b.len - 80) || a.n.x - b.n.x);
    const chosen = [];
    for (const gap of [24, 18, 10])
      for (const sp of spots)
        if (chosen.length < 6 && !chosen.includes(sp) && sp.len > 30 &&
            chosen.every((c) => Math.hypot(c.n.x - sp.n.x, c.n.z - sp.n.z) >= gap)) chosen.push(sp);
    for (let i = chosen.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
    }
    const otherBrands = BRANDS.map((_, i) => i).filter((i) => i !== brand);
    return chosen.map((sp, i) => {
      const bot = i === 0 ? null : BOTS[i - 1];
      const first = sp.path[0];
      return {
        id: i,
        isPlayer: i === 0,
        name: bot ? bot.name : playerName,
        brand: BRANDS[bot ? otherBrands[i - 1] : brand].name,
        color: bot ? bot.color : BRANDS[brand].color,
        maxSpeed: bot ? bot.speed * this.level.speed : 27,
        aggr: bot ? Math.min(1, bot.aggr * this.level.aggr) : 0.7,
        snatchCd: 0, fall: 0, safe: 0, boost: 0, hornCd: 0, delivered: 0, gripUp: 1, armor: 0,
        x: sp.n.x, z: sp.n.z, h: Math.atan2(first.x - sp.n.x, first.z - sp.n.z), vx: 0, vz: 0,
        punchCd: 0, punchAnim: 0, stun: 0, immune: 0, noPick: 0, ghost: 0, ghostCd: 0,
        hold: 0, holdPress: 0, steals: 0, onDivider: false,
        input: blankInput(),
        brain: bot || autoPlayer ? createBrain(this.rand) : null,
      };
    });
  }

  // Cows, potholes and nitro cans, placed on roads away from the action points.
  makeHazards() {
    const taken = [this.drop, ...this.route.pickups.map(([x, z]) => ({ x, z })), ...this.riders];
    const spot = (offset) => {
      for (let tries = 0; ; tries++) {
        const line = ROADS[Math.floor(this.rand() * 4)], along = -74 + this.rand() * 148;
        const side = (this.rand() < 0.5 ? -1 : 1) * offset;
        const p = this.rand() < 0.5 ? { x: line + side, z: along, axis: 'x', line } : { x: along, z: line + side, axis: 'z', line };
        const crossing = ROADS.some((r) => Math.abs(along - r) < 10);
        if (tries > 200 || (!crossing && taken.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > 12))) { taken.push(p); return p; }
      }
    };
    this.cows = Array.from({ length: 5 }, () => ({ ...spot(3.8), h: this.rand() * 6.28, to: null }));
    this.potholes = Array.from({ length: 7 }, () => spot(2.5));
    this.nitros = Array.from({ length: 4 }, () => ({ ...spot(1.5), wait: 0 }));
  }

  // A hard crash: the rider goes down and loses the parcel.
  accident(r, nx, nz) {
    if (r.safe > 0 || r.ghost > 0) return;
    r.stun = r.fall = 1.3 * (1 - 0.15 * r.armor);
    r.safe = 3.5;
    r.boost = 0;
    r.vx *= 0.35; r.vz *= 0.35;
    const lost = this.parcel.carrier === r.id;
    if (lost) {
      r.noPick = 2;
      this.releaseParcel(r, nx * 9 + nz * 4, nz * 9 - nx * 4);
    }
    this.emit('accident', { by: r.id, lost });
  }

  tough(r) { return 1 + 0.12 * r.armor; }

  // The police jeep turns up now and then and goes after whoever has the parcel.
  updatePolice(dt) {
    const p = this.police;
    if (!p) return;
    const c = this.parcel.carrier === null ? null : this.riders[this.parcel.carrier];
    if (!p.active) {
      p.wait -= dt;
      if (p.wait > 0 || !c) return;
      const far = this.nav.nodes.filter((n) => Math.hypot(n.x - c.x, n.z - c.z) > 45)
        .sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
      const n = far[Math.floor(this.rand() * 6)] || this.nav.nodes[0];
      Object.assign(p, { x: n.x, z: n.z, active: true, left: 14, path: null, repath: 0 });
      return this.emit('police');
    }
    p.left -= dt;
    if (p.left <= 0) { p.active = false; p.wait = 22; return this.emit('escaped'); }
    if (!c) return;
    p.repath -= dt;
    if (!p.path || p.repath <= 0) { p.path = this.nav.path(p.x, p.z, c.x, c.z); p.repath = 0.3; }
    while (p.path.length > 1 && Math.hypot(p.path[0].x - p.x, p.path[0].z - p.z) < 3) p.path.shift();
    const wp = p.path.length > 1 ? p.path[0] : c;
    const d = Math.hypot(wp.x - p.x, wp.z - p.z) || 1;
    const step = Math.min(d, 22.5 * dt);
    p.x += ((wp.x - p.x) / d) * step;
    p.z += ((wp.z - p.z) / d) * step;
    p.h = Math.atan2(wp.x - p.x, wp.z - p.z);
    if (Math.hypot(c.x - p.x, c.z - p.z) < 3 && c.ghost <= 0) {
      c.stun = 1.6;
      c.noPick = 3;
      c.vx = c.vz = 0;
      this.releaseParcel(c, Math.sin(p.h) * 14, Math.cos(p.h) * 14);
      p.active = false;
      p.wait = 28;
      this.emit('challan', { by: c.id });
    }
  }

  // Road lock: keep something on the tarmac and cancel the speed that was taking it off.
  keepOnRoad(o) {
    const edge = ROAD_HALF - 1;
    const near = (v) => ROADS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
    const lx = near(o.x), lz = near(o.z);
    const dx = Math.abs(o.x - lx), dz = Math.abs(o.z - lz);
    if (dx <= edge || dz <= edge) return;
    if (dx < dz) { o.x = lx + Math.sign(o.x - lx) * edge; o.vx = 0; }
    else { o.z = lz + Math.sign(o.z - lz) * edge; o.vz = 0; }
  }

  // With no steering input, follow the road instead of drifting toward the kerb.
  assist(r, dt) {
    if (!this.roadLock || r.input.steer || r.input.drift || r.stun > 0) return;
    if (Math.hypot(r.vx, r.vz) < 3) return;
    const alongZ = ROADS.find((l) => Math.abs(r.x - l) < ROAD_HALF);
    const alongX = ROADS.find((l) => Math.abs(r.z - l) < ROAD_HALF);
    if ((alongZ === undefined) === (alongX === undefined)) return; // junction: rider chooses
    const fx = Math.sin(r.h), fz = Math.cos(r.h);
    if (Math.abs(alongZ !== undefined ? fz : fx) < 0.5) return; // turning across on purpose
    const off = alongZ !== undefined ? r.x - alongZ : r.z - alongX;
    const pull = -Math.sign(off) * Math.max(0, Math.abs(off) - 4) * 0.12;
    const aim = alongZ !== undefined
      ? Math.atan2(pull, Math.sign(fz))
      : Math.atan2(Math.sign(fx), pull);
    r.h = wrap(r.h + clamp(wrap(aim - r.h), -1.6 * dt, 1.6 * dt));
  }

  snatch(r) {
    if (r.snatchCd > 0 || r.stun > 0) return;
    const c = this.parcel.carrier === null ? null : this.riders[this.parcel.carrier];
    if (!c || c === r || c.immune > 0 || Math.hypot(c.x - r.x, c.z - r.z) > SNATCH_RANGE) {
      r.snatchCd = 1.5;
      return this.emit('miss', { by: r.id });
    }
    r.snatchCd = SNATCH_COOLDOWN;
    r.punchAnim = 0.3;
    r.steals++;
    r.immune = 1.5;
    c.noPick = 1.5;
    this.parcel.carrier = r.id;
    this.emit('snatch', { by: r.id, from: c.id });
  }

  honk(r) {
    if (r.hornCd > 0) return;
    r.hornCd = 1;
    this.emit('horn', { by: r.id });
    for (const cow of this.cows) {
      if (Math.hypot(cow.x - r.x, cow.z - r.z) > 18) continue;
      // Shoo the cow to the edge of its road.
      const k = cow.axis, side = cow[k] >= cow.line ? 1 : -1;
      cow.to = cow.line + side * 6;
    }
  }

  updateHazards(dt) {
    for (const cow of this.cows) {
      if (cow.to === null) continue;
      const d = cow.to - cow[cow.axis];
      cow[cow.axis] += Math.sign(d) * Math.min(Math.abs(d), 4 * dt);
      if (Math.abs(d) < 0.1) cow.to = null;
    }
    for (const n of this.nitros) n.wait = Math.max(0, n.wait - dt);
    for (const r of this.riders) {
      const speed = Math.hypot(r.vx, r.vz);
      if (r.ghost <= 0) {
        for (const cow of this.cows) {
          const dx = r.x - cow.x, dz = r.z - cow.z, d = Math.hypot(dx, dz);
          if (d >= 2.4 || d < 1e-6) continue;
          const nx = dx / d, nz = dz / d, into = r.vx * nx + r.vz * nz;
          r.x = cow.x + nx * 2.4; r.z = cow.z + nz * 2.4;
          if (into < 0) { r.vx -= into * nx * 1.3; r.vz -= into * nz * 1.3; }
          if (into < -13 * this.tough(r)) { this.emit('moo'); this.accident(r, nx, nz); }
        }
      }
      const hole = r.ghost <= 0 && this.potholes.some((h) => Math.hypot(r.x - h.x, r.z - h.z) < 1.8);
      if (hole && !r.inHole && speed > 12) { r.vx *= 0.65; r.vz *= 0.65; this.emit('pothole', { by: r.id }); }
      r.inHole = hole;
      for (const n of this.nitros) {
        if (n.wait > 0 || Math.hypot(r.x - n.x, r.z - n.z) > 2.6) continue;
        n.wait = 12;
        r.boost = 3;
        r.vx += Math.sin(r.h) * 8; r.vz += Math.cos(r.h) * 8;
        this.emit('nitro', { by: r.id });
      }
    }
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  canHit(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d > PUNCH_RANGE || b.immune > 0) return false;
    return d < 2.8 || Math.abs(wrap(Math.atan2(dx, dz) - a.h)) < 1.9;
  }

  punch(r) {
    if (r.punchCd > 0 || r.stun > 0) return;
    r.punchCd = 0.9;
    r.punchAnim = 0.3;
    let victim = null, best = Infinity;
    for (const o of this.riders) {
      if (o === r || !this.canHit(r, o)) continue;
      const d = Math.hypot(o.x - r.x, o.z - r.z) - (this.parcel.carrier === o.id ? 10 : 0);
      if (d < best) { best = d; victim = o; }
    }
    if (!victim) return this.emit('whiff', { by: r.id });
    const d = Math.hypot(victim.x - r.x, victim.z - r.z) || 1;
    const nx = (victim.x - r.x) / d, nz = (victim.z - r.z) / d;
    victim.vx = victim.vx * 0.3 + nx * 9;
    victim.vz = victim.vz * 0.3 + nz * 9;
    victim.stun = 0.75;
    victim.immune = 1.2;
    this.emit('punch', { by: r.id, to: victim.id });
    if (this.parcel.carrier === victim.id) {
      r.steals++;
      victim.noPick = 1.6;
      const side = this.rand() < 0.5 ? 1 : -1;
      this.releaseParcel(victim, nx * 7 - nz * 5 * side, nz * 7 + nx * 5 * side);
      this.emit('drop', { by: r.id, from: victim.id });
    }
  }

  releaseParcel(r, vx, vz) {
    Object.assign(this.parcel, { carrier: null, x: r.x, z: r.z, vx, vz });
  }

  // Push a circle out of every solid box. Returns the impact speed.
  collideBoxes(o, radius, bounce) {
    let impact = 0;
    for (const b of this.layout.boxes) {
      const px = clamp(o.x, b.x0, b.x1), pz = clamp(o.z, b.z0, b.z1);
      let dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz);
      if (d >= radius) continue;
      if (d < 1e-6) { // centre inside: leave through the nearest face
        const faces = [[o.x - b.x0, -1, 0], [b.x1 - o.x, 1, 0], [o.z - b.z0, 0, -1], [b.z1 - o.z, 0, 1]];
        const [depth, fx, fz] = faces.sort((a, c) => a[0] - c[0])[0];
        dx = fx; dz = fz; d = 1;
        o.x += fx * (depth + radius); o.z += fz * (depth + radius);
      } else {
        o.x = px + (dx / d) * radius; o.z = pz + (dz / d) * radius;
      }
      const nx = dx / d, nz = dz / d, into = o.vx * nx + o.vz * nz;
      if (into < 0) { o.vx -= (1 + bounce) * into * nx; o.vz -= (1 + bounce) * into * nz; impact = Math.max(impact, -into); }
    }
    return impact;
  }

  drive(r, dt) {
    const inp = r.input, stunned = r.stun > 0;
    const fx = Math.sin(r.h), fz = Math.cos(r.h);
    const lx = fz, lz = -fx;
    let fwd = r.vx * fx + r.vz * fz;
    let lat = r.vx * lx + r.vz * lz;
    const max = r.maxSpeed * (this.parcel.carrier === r.id ? 0.8 : 1) * (r.ghost > 0 ? 1.08 : 1) * (r.boost > 0 ? 1.35 : 1);
    const throttle = stunned ? 0 : inp.throttle;

    if (throttle > 0 && fwd < max * throttle) fwd += 22 * dt * (1 - Math.max(0, fwd) / (max * 1.6));
    else if (throttle < 0) fwd -= (fwd > 1 ? 40 : 14) * dt;
    if (inp.brake) fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), (this.rain ? 26 : 38) * r.gripUp * dt);
    fwd *= Math.exp(-(throttle ? 0.15 : 0.8) * dt);
    if (fwd > max) fwd -= (fwd - max) * Math.min(1, 3 * dt);
    fwd = Math.max(fwd, -9);

    if (!stunned) {
      const grip = clamp(Math.abs(fwd) / 7, 0, 1);
      const rate = inp.drift ? 3.4 : 2.5;
      r.h = wrap(r.h + inp.steer * rate * grip * dt * (fwd < -0.5 ? -1 : 1));
    }
    lat *= Math.exp(-(inp.drift ? 2.2 : 9) * (this.rain ? 0.4 : 1) * r.gripUp * dt);

    const nfx = Math.sin(r.h), nfz = Math.cos(r.h);
    const k = inp.drift ? 0.25 : this.rain ? Math.min(0.75, 0.55 * r.gripUp) : 1; // while drifting the velocity lags behind the nose
    const ox = fx * fwd + lx * lat, oz = fz * fwd + lz * lat;
    const tx = nfx * fwd + nfz * lat, tz = nfz * fwd - nfx * lat;
    r.vx = ox + (tx - ox) * k;
    r.vz = oz + (tz - oz) * k;
    r.x += r.vx * dt;
    r.z += r.vz * dt;
  }

  collideRiders() {
    const list = this.riders;
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a.ghost > 0 || b.ghost > 0) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d >= RADIUS * 2 || d < 1e-6) continue;
        const nx = dx / d, nz = dz / d, push = (RADIUS * 2 - d) / 2;
        a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
        const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        const hit = rel < -17 && this.riders.find((r) => (r === a || r === b) && this.parcel.carrier === r.id);
        if (hit) this.accident(hit, hit === a ? -nx : nx, hit === a ? -nz : nz);
        if (rel < 0) { a.vx += nx * rel * 0.6; a.vz += nz * rel * 0.6; b.vx -= nx * rel * 0.6; b.vz -= nz * rel * 0.6; }
      }
  }

  updateTraffic(dt) {
    for (const v of this.vehicles) {
      const fx = Math.sin(v.h), fz = Math.cos(v.h);
      const blocked = this.riders.some((r) => {
        const dx = r.x - v.x, dz = r.z - v.z, f = dx * fx + dz * fz;
        return r.ghost <= 0 && f > 0 && f < 8 && Math.abs(dx * fz - dz * fx) < 2.5;
      });
      v.s += v.dir * v.speed * (blocked ? 0.3 : 1) * dt;
      Object.assign(v, loopPoint(v));
    }
    for (const r of this.riders) {
      if (r.ghost > 0) continue;
      for (const v of this.vehicles) {
        // Vehicle = two or three circles along its length.
        const len = v.kind === 'bus' ? 3 : v.kind === 'car' ? 1.3 : 0.7;
        const fx = Math.sin(v.h), fz = Math.cos(v.h);
        const t = clamp((r.x - v.x) * fx + (r.z - v.z) * fz, -len, len);
        const dx = r.x - (v.x + fx * t), dz = r.z - (v.z + fz * t), d = Math.hypot(dx, dz);
        const min = RADIUS + (v.kind === 'bus' ? 1.7 : 1.3);
        if (d >= min || d < 1e-6) continue;
        const nx = dx / d, nz = dz / d;
        r.x = v.x + fx * t + nx * min; r.z = v.z + fz * t + nz * min;
        const into = (r.vx - fx * v.speed) * nx + (r.vz - fz * v.speed) * nz;
        if (into < 0) {
          r.vx -= into * nx * 1.3; r.vz -= into * nz * 1.3;
          if (into < -13.5 * this.tough(r)) this.accident(r, nx, nz);
          else if (into < -6) this.emit('crash', { by: r.id });
        }
      }
    }
  }

  updateParcel(dt) {
    const p = this.parcel;
    if (p.carrier !== null) {
      const c = this.riders[p.carrier];
      p.x = c.x; p.z = c.z;
      return;
    }
    p.x += p.vx * dt; p.z += p.vz * dt;
    p.vx *= Math.exp(-3 * dt); p.vz *= Math.exp(-3 * dt);
    this.collideBoxes(p, 1.2, 0.5);
    if (this.roadLock) this.keepOnRoad(p); // a locked rider must always be able to reach it
    let best = null, bestD = PICK_RADIUS;
    for (const r of this.riders) {
      const d = Math.hypot(r.x - p.x, r.z - p.z);
      if (d < bestD && r.noPick <= 0 && r.stun <= 0 && this.nav.clear(r.x, r.z, p.x, p.z, 0)) { best = r; bestD = d; }
    }
    if (best) {
      p.carrier = best.id;
      best.immune = Math.max(best.immune, 1.2);
      this.emit('pickup', { by: best.id });
    }
  }

  ranking() {
    const winner = this.result?.winner;
    const score = (r) => (r.id === winner ? 1e6 : 0) +
      (this.mode === 'race' && this.parcel.carrier === r.id ? 5e4 : 0) + r.delivered * 1e5 + r.hold * 100 -
      Math.hypot(r.x - this.parcel.x, r.z - this.parcel.z) / 10;
    return [...this.riders].sort((a, b) => score(b) - score(a));
  }

  finish(winner, reason) {
    this.over = true;
    this.result = { winner, reason, time: this.time };
    this.emit('over');
  }

  update(dt) {
    if (this.over) return;
    if (this.countdown > 0) { this.countdown -= dt; return; }
    this.time += dt;

    for (const r of this.riders) {
      for (const k of ['punchCd', 'punchAnim', 'stun', 'immune', 'noPick', 'ghost', 'ghostCd', 'snatchCd', 'fall', 'safe', 'boost', 'hornCd']) r[k] = Math.max(0, r[k] - dt);
      if (r.brain) think(r, this, dt);
      const inp = r.input;
      if (inp.power && r.ghostCd <= 0) { r.ghost = GHOST_TIME; r.ghostCd = GHOST_COOLDOWN; this.emit('power', { by: r.id }); }
      if (inp.punch) this.punch(r);
      if (inp.snatch) this.snatch(r);
      if (inp.horn) this.honk(r);
      // Holding punch while carrying throws the parcel forward.
      r.holdPress = inp.punchHeld && this.parcel.carrier === r.id ? r.holdPress + dt : 0;
      if (r.holdPress > 0.5) {
        r.holdPress = 0;
        r.noPick = 0.8;
        this.releaseParcel(r, Math.sin(r.h) * 42, Math.cos(r.h) * 42);
        this.emit('throw', { by: r.id });
      }
      inp.punch = inp.power = inp.snatch = inp.horn = false;

      if (r.isPlayer) this.assist(r, dt);
      this.drive(r, dt);
      const impact = this.collideBoxes(r, RADIUS, 0.25);
      if (impact > 21 * this.tough(r)) this.accident(r, -Math.sin(r.h), -Math.cos(r.h));
      else if (impact > 10) { r.vx *= 0.7; r.vz *= 0.7; this.emit('crash', { by: r.id }); }
      const on = this.layout.dividers.some((d) => Math.abs(r.x - d.x) < d.w / 2 + 0.3 && Math.abs(r.z - d.z) < d.d / 2);
      if (on && !r.onDivider && r.ghost <= 0) { r.vx *= 0.88; r.vz *= 0.88; }
      r.onDivider = on;
    }
    this.collideRiders();
    this.updateTraffic(dt);
    this.updateHazards(dt);
    this.updatePolice(dt);
    for (const r of this.riders) {
      this.collideBoxes(r, RADIUS, 0);
      r.x = clamp(r.x, -BOUND, BOUND); r.z = clamp(r.z, -BOUND, BOUND);
      if (this.roadLock && r.isPlayer) this.keepOnRoad(r);
    }
    this.updateParcel(dt);

    const c = this.parcel.carrier;
    if (c !== null) this.riders[c].hold += dt;

    if (this.mode === 'race') {
      const now = this.parcel.carrier;
      if (now !== null && Math.hypot(this.riders[now].x - this.drop.x, this.riders[now].z - this.drop.z) < DROP_RADIUS) {
        const r = this.riders[now];
        r.delivered++;
        this.emit('deliver', { by: now });
        if (r.delivered >= this.target) this.finish(now, 'delivery');
        else this.respawnParcel();
      } else if (this.time >= this.limit) this.finish(this.topHolder(), 'timeout');
    } else if (this.time >= DM_TIME) this.finish(this.topHolder(), 'timeout');
  }

  respawnParcel() {
    const [x, z] = this.route.pickups[Math.floor(this.rand() * this.route.pickups.length)];
    this.pickup = { x, z };
    Object.assign(this.parcel, { carrier: null, x, z, vx: 0, vz: 0 });
  }

  // Null when nobody ever touched the parcel.
  topHolder() {
    const points = (r) => r.delivered * 1e4 + r.hold;
    const top = this.riders.reduce((a, b) => (points(b) > points(a) ? b : a));
    return points(top) > 0 ? top.id : null;
  }
}
