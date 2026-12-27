import './style.css';
import { ROUTES, BRANDS, ROADS, BLOCKS, DM_TIME, GHOST_TIME, GHOST_COOLDOWN } from './config.js';
import { Game, SNATCH_RANGE } from './sim.js';
import { Sound } from './audio.js';
import { PARTS, MAX_LEVEL, price, loadGarage, saveGarage, buy, reward } from './garage.js';
import { View, ZOOMS } from './scene.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const view = new View($('game'));
const sound = new Sound();
const keys = {};
let game = null, mode = 'race', paused = false, autoBrake = true, inMenu = true, roadLock = true;
try { roadLock = localStorage.getItem('kalesh-road') !== '0'; } catch { /* storage blocked */ }
let toastTimer = 0, hudTimer = 0, punchQueued = false, powerQueued = false, endTimer = null;
let snatchQueued = false, hornQueued = false, lastCount = 0;

// ---------- Garage ----------
const garage = loadGarage();
function showGarage() {
  $('coins').textContent = garage.coins;
  $('shop').replaceChildren(...PARTS.map((part) => {
    const level = garage[part.id], maxed = level >= MAX_LEVEL;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = `buy-${part.id}`;
    btn.disabled = maxed || garage.coins < price(level);
    btn.innerHTML = `<span>${part.name} ${'★'.repeat(level)}${'☆'.repeat(MAX_LEVEL - level)}<br><small>${part.info}</small></span><span>${maxed ? 'MAX' : price(level) + ' 🪙'}</span>`;
    btn.onclick = () => { if (buy(garage, part.id)) showGarage(); };
    return btn;
  }));
}
showGarage();

// ---------- Menu ----------
BRANDS.forEach((b, i) => $('brand').add(new Option(b.name, i)));
ROUTES.forEach((r, i) => $('route').add(new Option(`${i + 1}. ${r.name}`, i)));
const showBlurb = () => ($('blurb').textContent = ROUTES[$('route').value].blurb);
const conditions = () => ({ rain: $('rain').value === '1', police: $('police').value === '1' });
function preview() {
  // Live city behind the menu.
  showBlurb();
  game = new Game({ route: ROUTES[$('route').value], mode, autoPlayer: true, ...conditions() });
  view.night = $('night').value === '1';
  view.load(game);
}
for (const id of ['route', 'rain', 'night', 'police']) $(id).onchange = preview;
$('shuffle').onclick = () => {
  const cur = Number($('route').value);
  $('route').value = (cur + 1 + Math.floor(Math.random() * (ROUTES.length - 1))) % ROUTES.length;
  preview();
};
for (const btn of $('modes').children)
  btn.onclick = () => {
    mode = btn.dataset.mode;
    for (const b of $('modes').children) b.classList.toggle('on', b === btn);
  };
try { $('name').value = localStorage.getItem('kalesh-name') || 'Raju'; } catch { /* storage blocked */ }

function start() {
  const name = $('name').value.trim() || 'Raju';
  try { localStorage.setItem('kalesh-name', name); } catch { /* storage blocked */ }
  clearTimeout(endTimer);
  game = new Game({ route: ROUTES[$('route').value], mode, playerName: name, brand: Number($('brand').value),
    level: $('level').value, target: Number($('target').value), upgrades: garage, roadLock, ...conditions() });
  view.night = $('night').value === '1';
  sound.unlock();
  lastCount = 0; snatchQueued = hornQueued = false;
  view.load(game);
  inMenu = false; paused = false; punchQueued = powerQueued = false; toastTimer = 0;
  for (const k in keys) keys[k] = false;
  $('toast').textContent = '';
  for (const id of ['menu', 'end', 'pause']) $(id).classList.add('hidden');
  $('hud').classList.remove('hidden');
  document.activeElement?.blur();
  updateHud();
}
function toMenu() {
  clearTimeout(endTimer);
  inMenu = true; paused = false;
  showGarage();
  for (const id of ['hud', 'end', 'pause']) $(id).classList.add('hidden');
  $('menu').classList.remove('hidden');
  preview();
}
$('start').onclick = start;
$('again').onclick = start;
$('change').onclick = toMenu;
$('quit').onclick = toMenu;

// ---------- Input ----------
const KEYMAP = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', ArrowUp: 'up', ArrowDown: 'down',
  ArrowLeft: 'left', ArrowRight: 'right', KeyF: 'snatch', KeyH: 'horn', ShiftLeft: 'drift', ShiftRight: 'drift', Space: 'punch', KeyE: 'power' };

function press(key, down) {
  if (down && !keys[key]) {
    if (key === 'punch') punchQueued = true;
    if (key === 'power') powerQueued = true;
    if (key === 'snatch') snatchQueued = true;
    if (key === 'horn') hornQueued = true;
  }
  keys[key] = down;
}
function togglePause(force) {
  if (inMenu || game.over) return;
  paused = force ?? !paused;
  for (const k in keys) keys[k] = false;
  $('pause').classList.toggle('hidden', !paused);
}
function cycleZoom() {
  view.zoom = (view.zoom + 1) % ZOOMS.length;
  $('zoom').textContent = ZOOMS[view.zoom].name;
}
function toggleAuto() {
  autoBrake = !autoBrake;
  $('autoBtn').textContent = `Auto-brake: ${autoBrake ? 'ON' : 'OFF'}`;
}
function toggleMute() {
  sound.toggle();
  $('muteBtn').textContent = sound.muted ? '🔇' : '🔊';
}
$('muteBtn').textContent = sound.muted ? '🔇' : '🔊';
$('muteBtn').onclick = (e) => { toggleMute(); e.currentTarget.blur(); };
function toggleRoad() {
  roadLock = !roadLock;
  if (game) game.roadLock = roadLock;
  $('roadBtn').textContent = `Road lock: ${roadLock ? 'ON' : 'OFF'}`;
  try { localStorage.setItem('kalesh-road', roadLock ? '1' : '0'); } catch { /* storage blocked */ }
}
$('roadBtn').textContent = `Road lock: ${roadLock ? 'ON' : 'OFF'}`;
$('roadBtn').onclick = (e) => { toggleRoad(); e.currentTarget.blur(); };
// Full screen gives the sideways view more room, where the browser allows it.
if (!document.documentElement.requestFullscreen) $('fullBtn').classList.add('hidden');
$('fullBtn').onclick = async (e) => {
  e.currentTarget.blur();
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { toast('Yahan full screen allowed nahi hai'); }
};
window.addEventListener('keydown', (e) => {
  if (inMenu || !$('end').classList.contains('hidden')) return;
  if (e.code === 'KeyP' || e.code === 'Escape') return void (!e.repeat && togglePause());
  if (e.code === 'KeyV') return void (!e.repeat && cycleZoom());
  if (e.code === 'KeyL') return void (!e.repeat && toggleRoad());
  if (e.code === 'KeyM') return void (!e.repeat && toggleMute());
  if (e.code === 'KeyB') return void (!e.repeat && toggleAuto());
  const k = KEYMAP[e.code];
  if (k) { e.preventDefault(); if (!e.repeat && !paused) press(k, true); }
});
window.addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) { e.preventDefault(); keys[k] = false; } });
window.addEventListener('blur', () => togglePause(true));
document.addEventListener('visibilitychange', () => document.hidden && togglePause(true));

for (const btn of document.querySelectorAll('[data-key]')) {
  const set = (down) => (e) => {
    e.preventDefault();
    if (down) btn.setPointerCapture?.(e.pointerId);
    btn.classList.toggle('down', down);
    press(btn.dataset.key, down);
  };
  btn.addEventListener('pointerdown', set(true));
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, set(false));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
window.addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true });
$('zoomBtn').onclick = (e) => { cycleZoom(); e.currentTarget.blur(); };
$('pauseBtn').onclick = (e) => { togglePause(); e.currentTarget.blur(); };
$('autoBtn').onclick = (e) => { toggleAuto(); e.currentTarget.blur(); };
$('resume').onclick = () => togglePause(false);

function readInput() {
  const me = game.riders[0], inp = me.input;
  const speed = me.vx * Math.sin(me.h) + me.vz * Math.cos(me.h);
  inp.throttle = keys.up ? 1 : keys.down ? -1 : 0;
  inp.steer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
  inp.drift = !!keys.drift;
  // Auto-brake: stops you when you let go, and before you ram a wall.
  const look = 2 + speed * 0.25;
  const wall = speed > 12 && !game.nav.clear(me.x, me.z, me.x + Math.sin(me.h) * look, me.z + Math.cos(me.h) * look, 0.3);
  inp.brake = !!keys.brake || (autoBrake && ((inp.throttle === 0 && speed > 0) || (wall && !inp.drift && !inp.steer)));
  inp.punch ||= punchQueued;
  inp.power ||= powerQueued;
  inp.punchHeld = !!keys.punch;
  inp.snatch ||= snatchQueued;
  inp.horn ||= hornQueued;
}

// ---------- HUD ----------
const who = (id) => (id === 0 ? 'Tum' : game.riders[id].name);
function toast(text) { $('toast').textContent = text; toastTimer = 2; }

function onEvent(e) {
  const me = e.by === 0;
  // Only play sounds for things near the player.
  const src = e.by === undefined ? null : game.riders[e.by];
  const near = !src || e.by === 0 || e.to === 0 || e.from === 0 || Math.hypot(src.x - game.riders[0].x, src.z - game.riders[0].z) < 30;
  if (e.type === 'challan') sound.play('accident', me ? 1 : 0.55);
  if (near && !(e.type === 'miss' && !me)) sound.play(e.type, me ? 1 : 0.55);
  if (e.type === 'police') toast('🚓 Police! Parcel wale, bhaag!');
  else if (e.type === 'escaped') toast('😮‍💨 Police thak gayi');
  else if (e.type === 'challan') { toast(me ? '🚓 Challan kat gaya! Parcel gaya!' : `🚓 ${who(e.by)} ka challan! Parcel sadak pe!`); if (me) view.shake = 1; }
  else if (e.type === 'snatch') {
    toast(me ? '🤏 Snatch! Parcel ab tumhara!' : e.from === 0 ? `😱 ${who(e.by)} parcel jhapat le gaya!` : `🤏 ${who(e.by)} ne ${who(e.from)} se jhapta!`);
  } else if (e.type === 'accident') {
    if (me) { view.shake = 1.4; try { navigator.vibrate?.(200); } catch { /* not supported */ } }
    if (me || e.lost) toast(me ? (e.lost ? '💥 Accident! Parcel gir gaya!' : '💥 Accident! Utho utho!') : `💥 ${who(e.by)} ka accident! Parcel sadak pe!`);
  } else if (e.type === 'nitro' && me) toast('🚀 Jugaad Nitro!');
  else if (e.type === 'pothole' && me) { view.shake = 0.5; toast('🕳️ Smart City ka gaddha!'); }
  else if (e.type === 'deliver' && !game.over) toast(`✅ ${who(e.by)}: delivery ${game.riders[e.by].delivered}/${game.target}! Naya parcel aaya`);
  else if (e.type === 'pickup') toast(me ? (game.mode === 'race' ? '📦 Parcel tumhara! Green zone bhaago!' : '📦 Parcel tumhara! Bach ke raho!') : `📦 ${who(e.by)} le uda!`);
  else if (e.type === 'drop') { toast(me ? '👊 Dhishoom! Parcel chheen liya!' : e.from === 0 ? `😭 ${who(e.by)} ne parcel gira diya!` : `💥 Kalesh! ${who(e.by)} ne ${who(e.from)} ko thoka`); if (me || e.from === 0) view.shake = 0.8; }
  else if (e.type === 'punch' && e.to === 0) { view.shake = 0.6; toast(`🥴 ${who(e.by)}: "Side de bhai!"`); }
  else if (e.type === 'crash' && me) { view.shake = 0.6; toast('🛺 "Andha hai kya?!"'); }
  else if (e.type === 'power') toast(me ? '✨ Papa Ki Pari mode!' : `✨ ${who(e.by)} ban gaye Papa Ki Pari!`);
  else if (e.type === 'throw') toast(me ? '🤾 Parcel phenk diya!' : `🤾 ${who(e.by)} ne phenka!`);
  else if (e.type === 'over') endTimer = setTimeout(showEnd, 1200);
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function updateHud() {
  const me = game.riders[0], p = game.parcel, race = game.mode === 'race';
  $('who').innerHTML = `<b>${esc(me.name)}</b> · ${me.brand}`;
  $('carrier').textContent = `📦 ${p.carrier === null ? 'Sadak par pada hai!' : p.carrier === 0 ? 'Tumhare paas' : game.riders[p.carrier].name}`;
  const toDrop = p.carrier === 0 && race;
  const goal = toDrop ? game.drop : p;
  $('dist').textContent = p.carrier === 0 && !race ? '🏃 Bhaagte raho!' :
    `${toDrop ? '🟢 Drop' : '🎯 Parcel'}: ${Math.round(Math.hypot(goal.x - me.x, goal.z - me.z))} m`;
  const ranked = game.ranking();
  $('rank').textContent = `🏆 Rank ${ranked.indexOf(me) + 1}/6`;
  $('timer').textContent = clock(race ? game.time : Math.max(0, DM_TIME - game.time));
  $('modeName').textContent = `${race ? `RACE · max ${clock(game.limit)}` : 'DEATHMATCH'} · ${game.route.name}`;
  $('board').innerHTML = [...game.riders].sort((a, b) => b.hold - a.hold)
    .map((r) => `<li class="${r.isPlayer ? 'me' : ''}">${p.carrier === r.id ? '📦 ' : ''}${esc(r.name)} ${race && game.target > 1 ? `✅${r.delivered} · ` : ''}${r.hold.toFixed(1)}s</li>`).join('');
  const bar = $('power');
  const active = me.ghost > 0;
  bar.firstElementChild.style.width = `${100 * (active ? me.ghost / GHOST_TIME : 1 - me.ghostCd / GHOST_COOLDOWN)}%`;
  bar.lastElementChild.textContent = active ? `✨ Pari mode ${me.ghost.toFixed(1)}s` : me.ghostCd > 0 ? `Recharge ${Math.ceil(me.ghostCd)}s` : '✨ Papa Ki Pari (E)';
  const c = p.carrier === null ? null : game.riders[p.carrier];
  const can = !!c && c !== me && me.snatchCd <= 0 && c.immune <= 0 && Math.hypot(c.x - me.x, c.z - me.z) <= SNATCH_RANGE;
  $('snatchBtn').classList.toggle('ready', can);
  $('snatchTouch').classList.toggle('ready', can);
  $('snatchBtn').textContent = me.snatchCd > 0 ? `⏳ Snatch ${Math.ceil(me.snatchCd)}s` : '🤏 Snatch (F)';
  drawMap();
}

const map = $('map').getContext('2d');
function drawMap() {
  const s = 160 / 184, at = (v) => (v + 92) * s;
  map.clearRect(0, 0, 160, 160);
  map.strokeStyle = '#666a75'; map.lineWidth = 14 * s;
  for (const l of ROADS) {
    map.beginPath(); map.moveTo(at(l), at(-88)); map.lineTo(at(l), at(88));
    map.moveTo(at(-88), at(l)); map.lineTo(at(88), at(l)); map.stroke();
  }
  game.layout.blocks.forEach(({ cx, cz, type }) => {
    map.fillStyle = type === 'lake' ? '#2f9fd0' : type === 'park' || type === 'orchard' ? '#4f8a3c' : '#55466e';
    map.fillRect(at(cx - BLOCKS[2] / 3), at(cz - BLOCKS[2] / 3), 36 * s, 36 * s);
  });
  const dot = (x, z, r, color) => { map.fillStyle = color; map.beginPath(); map.arc(at(x), at(z), r, 0, 7); map.fill(); };
  if (game.mode === 'race') { dot(game.drop.x, game.drop.z, 7, '#06d66a'); }
  if (game.police?.active) dot(game.police.x, game.police.z, 6, Math.floor(performance.now() / 200) % 2 ? '#ff1a1a' : '#1a5cff');
  for (const c of game.cows) dot(c.x, c.z, 2.5, '#c9a27e');
  for (const n of game.nitros) if (n.wait <= 0) dot(n.x, n.z, 3, '#00e5ff');
  for (const r of game.riders) dot(r.x, r.z, r.isPlayer ? 5 : 4, r.isPlayer ? '#ffffff' : '#' + r.color.toString(16).padStart(6, '0'));
  const p = game.parcel;
  map.fillStyle = '#ff9f1c'; map.strokeStyle = '#000'; map.lineWidth = 1.5;
  map.fillRect(at(p.x) - 4, at(p.z) - 4, 8, 8); map.strokeRect(at(p.x) - 4, at(p.z) - 4, 8, 8);
}

function showEnd() {
  if (inMenu || !game.over) return;
  const { winner, reason, time } = game.result;
  const race = game.mode === 'race';
  $('banner').textContent = winner === null ? '🤷 Kisi ne parcel chhua hi nahi!' :
    winner === 0 ? '🎉 JEET GAYE! Paisa vasool!' : `😤 ${game.riders[winner].name} baazi maar gaye!`;
  $('endInfo').textContent = race && reason === 'delivery' ? `${game.target > 1 ? game.target + ' delivery, ' : 'Delivery '}time: ${time.toFixed(1)}s · ${game.route.name}` :
    `${race ? 'Time khatam, delivery nahi hui. Hold time se faisla.' : `Match time: ${clock(time)}`} · ${game.route.name}`;
  $('results').innerHTML = '<tr><th>#</th><th>Rider</th><th>Hold</th><th>Chheena</th></tr>' +
    game.ranking().map((r, i) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}<small>${r.brand}</small></td><td>${r.hold.toFixed(1)}s</td><td>${r.steals}</td></tr>`).join('');
  const won = reward(game);
  garage.coins += won;
  saveGarage(garage);
  $('earned').textContent = `+${won} 🪙 · total ${garage.coins}. Garage mein scooter upgrade karo!`;
  $('hud').classList.add('hidden');
  $('end').classList.remove('hidden');
}

// ---------- Loop ----------
const STEP = 1 / 60;
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused && !inMenu) {
    acc += dt;
    while (acc >= STEP) {
      readInput();
      game.update(STEP);
      punchQueued = powerQueued = snatchQueued = hornQueued = false;
      acc -= STEP;
    }
    game.events.splice(0).forEach(onEvent);
    const count = Math.ceil(game.countdown);
    if (count !== lastCount) { sound.play(count > 0 ? 'tick' : 'go'); lastCount = count; }
    $('count').textContent = game.countdown > 0 ? Math.ceil(game.countdown) : game.time < 0.8 && !game.over ? 'BHAAGO!' : '';
    toastTimer -= dt;
    if (toastTimer <= 0) $('toast').textContent = '';
    hudTimer -= dt;
    if (hudTimer <= 0) { updateHud(); hudTimer = 0.1; }
  } else if (inMenu) {
    game.countdown = 0;
    game.update(dt);
    game.events.length = 0;
    if (game.over) preview();
  }
  const me = game.riders[0];
  sound.update(!paused && !inMenu && !game.over, Math.hypot(me.vx, me.vz));
  const cop = game.police;
  const live = !paused && !inMenu && !game.over;
  sound.ambience(live && game.rain, live && cop?.active ? Math.max(0.15, 1 - Math.hypot(cop.x - me.x, cop.z - me.z) / 90) : 0);
  view.render(paused ? 0 : dt);
}
preview();
requestAnimationFrame(frame);
if (import.meta.env.DEV) window.__kalesh = () => game;
