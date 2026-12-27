// Coins and scooter upgrades, kept in this browser.
export const PARTS = [
  { id: 'engine', name: '🏎️ Engine', info: 'top speed' },
  { id: 'grip', name: '🛞 Tyre', info: 'grip aur brake' },
  { id: 'armor', name: '🛡️ Bumper', info: 'accident se bachav' },
];
export const MAX_LEVEL = 3;
export const price = (level) => 100 * (level + 1);
const KEY = 'kalesh-garage';

export function loadGarage() {
  const fresh = { coins: 0, engine: 0, grip: 0, armor: 0 };
  try { return { ...fresh, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return fresh; }
}
export function saveGarage(g) {
  try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { /* storage blocked */ }
}
export function buy(g, id) {
  const cost = price(g[id]);
  if (g[id] >= MAX_LEVEL || g.coins < cost) return false;
  g.coins -= cost;
  g[id]++;
  saveGarage(g);
  return true;
}
export function reward(game) {
  const me = game.riders[0];
  return 20 + (game.result.winner === 0 ? 80 : 0) + me.delivered * 30 + me.steals * 10 + Math.floor(me.hold);
}
