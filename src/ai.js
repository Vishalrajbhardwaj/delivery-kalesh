// Bot brain. Writes into rider.input, exactly like the keyboard does for the player.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createBrain(rand) {
  return { path: null, goal: null, repath: 0, stuck: 0, recover: 0, recoverSteer: 1, react: 0, flee: null, rand };
}

function chooseGoal(bot, game) {
  const b = bot.brain, p = game.parcel;
  if (p.carrier === null) return { x: p.x, z: p.z };
  const carrier = game.riders[p.carrier];

  if (carrier === bot) {
    if (game.mode === 'race') return game.drop;
    // Deathmatch carrier: run to the node that is farthest from every chaser.
    const threats = game.riders.filter((r) => r !== bot);
    const score = (n) => Math.min(...threats.map((t) => dist(t, n))) - 0.35 * dist(bot, n);
    const near = b.flee && Math.min(...threats.map((t) => dist(t, b.flee)));
    if (!b.flee || dist(bot, b.flee) < 8 || near < 12) {
      b.flee = game.nav.nodes.reduce((best, n) => (score(n) > score(best) ? n : best));
    }
    return b.flee;
  }

  const d = dist(bot, carrier);
  // Cautious bots set an ambush between the carrier and the drop zone.
  if (game.mode === 'race' && bot.aggr < 0.5 && d > 25 && dist(bot, game.drop) < dist(carrier, game.drop)) {
    const route = game.nav.path(carrier.x, carrier.z, game.drop.x, game.drop.z);
    return route[Math.min(1, route.length - 1)];
  }
  const lead = Math.min(d / 30, 1.0);
  const ahead = { x: carrier.x + carrier.vx * lead, z: carrier.z + carrier.vz * lead };
  return game.nav.clear(carrier.x, carrier.z, ahead.x, ahead.z, 0) ? ahead : carrier;
}

export function think(bot, game, dt) {
  const b = bot.brain, inp = bot.input;
  inp.throttle = 1; inp.steer = 0; inp.drift = false; inp.brake = false;
  inp.punch = inp.power = inp.snatch = inp.horn = false;
  if (bot.stun > 0) return;

  const speed = Math.hypot(bot.vx, bot.vz);
  const target = chooseGoal(bot, game);

  b.repath -= dt;
  if (!b.path || b.repath <= 0 || dist(b.goal, target) > 8) {
    b.goal = { x: target.x, z: target.z };
    b.path = game.nav.path(bot.x, bot.z, target.x, target.z);
    b.repath = 0.5 + b.rand() * 0.3;
  }
  // Skip any waypoint we can already see past.
  while (b.path.length > 1 && (dist(bot, b.path[0]) < 6 ||
         game.nav.clear(bot.x, bot.z, b.path[1].x, b.path[1].z, 2.2))) b.path.shift();
  const wp = b.path.length === 1 ? target : b.path[0];

  const diff = wrap(Math.atan2(wp.x - bot.x, wp.z - bot.z) - bot.h);
  inp.steer = clamp(diff * 3, -1, 1);
  if (Math.abs(diff) > 0.9 && speed > 13) { inp.drift = true; inp.throttle = 0.3; }
  if (Math.abs(diff) > 1.6 && speed > 9) { inp.throttle = 0; inp.brake = true; }
  // Slow down before a sharp corner.
  if (b.path.length > 1 && dist(bot, wp) < 14 && speed > 16) {
    const next = b.path[1];
    const turn = Math.abs(wrap(Math.atan2(next.x - wp.x, next.z - wp.z) - Math.atan2(wp.x - bot.x, wp.z - bot.z)));
    if (turn > 0.7) { inp.throttle = 0; inp.brake = speed > 19; }
  }

  // Dodge traffic ahead.
  if (bot.ghost <= 0) {
    for (const v of [...game.vehicles, ...game.cows]) {
      const dx = v.x - bot.x, dz = v.z - bot.z, d = Math.hypot(dx, dz);
      if (d > 11) continue;
      const rel = wrap(Math.atan2(dx, dz) - bot.h);
      if (Math.abs(rel) < 0.6) {
        inp.steer = clamp(inp.steer - Math.sign(rel || 1) * (1.1 - d / 14), -1, 1);
        if (bot.ghostCd <= 0 && d < 7 && b.rand() < bot.aggr * 0.05) inp.power = true;
      }
    }
  }

  // Honk at cows in the way.
  if (game.cows.some((c) => dist(c, bot) < 14 && Math.abs(wrap(Math.atan2(c.x - bot.x, c.z - bot.z) - bot.h)) < 0.4)) inp.horn = true;

  // Snatch, after a moment's hesitation.
  const holder = game.parcel.carrier === null ? null : game.riders[game.parcel.carrier];
  if (b.grabby && holder && holder !== bot && bot.snatchCd <= 0 && holder.immune <= 0 && dist(bot, holder) < 4.8) {
    b.grab = (b.grab || 0) + dt;
    if (b.grab > 0.3 - bot.aggr * 0.15) { inp.snatch = true; b.grab = 0; b.grabby = false; }
  } else b.grab = 0;

  // Wall feelers.
  const probe = (angle, len) => game.nav.clear(bot.x, bot.z,
    bot.x + Math.sin(bot.h + angle) * len, bot.z + Math.cos(bot.h + angle) * len, 0.6);
  const look = 3 + speed * 0.2;
  if (!probe(0, look) && dist(bot, wp) > look) {
    if (probe(0.6, look)) inp.steer = 1;
    else if (probe(-0.6, look)) inp.steer = -1;
    if (speed > 14) inp.throttle = 0.2;
  }

  // Stuck recovery: back off, turn, replan.
  if (b.recover > 0) {
    b.recover -= dt;
    inp.throttle = -1; inp.steer = b.recoverSteer; inp.drift = false; inp.brake = false;
    if (b.recover <= 0) b.path = null;
  } else {
    b.stuck = speed < 3 && game.countdown <= 0 ? b.stuck + dt : 0;
    if (b.stuck > 0.9) { b.stuck = 0; b.recover = 0.7; b.recoverSteer = b.rand() < 0.5 ? -1 : 1; }
  }

  // Punching: aggressive bots react faster.
  const carrier = game.parcel.carrier === null ? null : game.riders[game.parcel.carrier];
  let victim = null;
  if (carrier && carrier !== bot && game.canHit(bot, carrier)) victim = carrier;
  else {
    const other = game.riders.find((r) => r !== bot && game.canHit(bot, r));
    if (other && (carrier === bot || b.rand() < bot.aggr * 0.01)) victim = other;
  }
  // With a snatch ready, grab instead of punching the carrier.
  if (victim && bot.punchCd <= 0 && !(victim === carrier && bot.snatchCd <= 0 && b.grabby)) {
    b.react += dt;
    if (b.react > 0.55 - bot.aggr * 0.35) { inp.punch = true; b.react = 0; b.grabby = b.rand() < 0.3; }
  } else b.react = 0;

  // Papa Ki Pari while carrying and being mobbed.
  if (carrier === bot && bot.ghostCd <= 0 && game.riders.some((r) => r !== bot && dist(r, bot) < 9))
    inp.power = b.rand() < 0.04;
}
