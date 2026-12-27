// Everything you see. Built only from Three.js primitives and canvas textures.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROADS, ROAD_HALF, BOUND } from './config.js';
import { DROP_RADIUS } from './sim.js';

const PAINT = [0xf4a261, 0xe76f51, 0x2a9d8f, 0xe9c46a, 0xef476f, 0x118ab2, 0x8ac926, 0xf77f00, 0x9b5de5];
const SIGNS = ['SHARMA SWEETS', 'PAPPU MOBILE', 'GUPTA KIRANA', 'BUNTY TAILOR', 'CHAI PE CHARCHA',
  'LASSI LAND', 'VERMA ELECTRIC', 'DOSA DARBAR', 'NAKLI NAHI STORE', 'MUNNA GARAGE',
  'BIRYANI BOLE TOH', 'AUNTY TUITIONS', 'PAAN CORNER', 'SASTA BAZAAR'];
const HOARDINGS = ['AB HOGA KALESH!', 'HORN OK PLEASE', 'JALDI NAHI, PAR ABHI', 'PADOSI BHI JALEGA',
  'UDHAAR BAND HAI', 'CHAI PIYO, MAST JIYO'];

const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  ball: new THREE.IcosahedronGeometry(1, 0),
  cone: new THREE.ConeGeometry(1, 1, 8),
};

// Collects coloured primitives and merges them into one draw call.
class Builder {
  constructor() { this.parts = []; this.m = new THREE.Object3D(); }
  add(shape, color, x, y, z, sx, sy, sz, ry = 0, rz = 0) {
    const g = geo[shape].index ? geo[shape].toNonIndexed() : geo[shape].clone();
    g.deleteAttribute('uv');
    this.m.position.set(x, y, z);
    this.m.rotation.set(0, ry, rz);
    this.m.scale.set(sx, sy, sz);
    this.m.updateMatrix();
    g.applyMatrix4(this.m.matrix);
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(g);
  }
  box(color, x, y, z, w, h, d, ry) { this.add('box', color, x, y, z, w, h, d, ry); }
  cyl(color, x, y, z, r, h) { this.add('cyl', color, x, y, z, r, h, r); }
  mesh(material = new THREE.MeshLambertMaterial({ vertexColors: true })) {
    const g = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    return new THREE.Mesh(g, material);
  }
}

const textures = new Map();
function textTexture(text, bg, fg, w = 512, h = 128) {
  const key = [text, bg, fg, w, h].join('|');
  if (textures.has(key)) return textures.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = h * 0.55;
  do { g.font = `900 ${size}px system-ui, sans-serif`; size -= 2; } while (g.measureText(text).width > w - 40);
  g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  textures.set(key, t);
  return t;
}

function sign(text, w, h, bg, fg) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: textTexture(text, bg, fg, 512, Math.round((512 * h) / w)) }));
}

function label(text, color) {
  const tex = textTexture(text, color, '#ffffff', 256, 64);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  s.scale.set(3.2, 0.8, 1);
  return s;
}

function buildCity(layout, route) {
  const root = new THREE.Group(), b = new Builder();
  const pick = (i) => PAINT[((i % PAINT.length) + PAINT.length) % PAINT.length];
  const addSign = (mesh, x, y, z, ry) => { mesh.position.set(x, y, z); mesh.rotation.y = ry; root.add(mesh); };

  b.box(route.ground, 0, -0.6, 0, 420, 1, 420);
  // Roads, lane dashes, zebra crossings
  for (const line of ROADS) {
    b.box(0x42454d, line, -0.05, 0, ROAD_HALF * 2, 0.1, BOUND * 2);
    b.box(0x42454d, 0, -0.045, line, BOUND * 2, 0.1, ROAD_HALF * 2);
    for (let p = -84; p <= 84; p += 8) {
      if (ROADS.some((r) => Math.abs(p - r) < 10)) continue;
      b.box(0xf5e663, line, 0.02, p, 0.3, 0.02, 3);
      b.box(0xf5e663, p, 0.02, line, 3, 0.02, 0.3);
    }
  }
  for (const x of ROADS) for (const z of ROADS)
    for (let k = -5; k <= 5; k += 2)
      for (const s of [-8.5, 8.5]) {
        b.box(0xeeeeee, x + k, 0.015, z + s, 1, 0.02, 2);
        b.box(0xeeeeee, x + s, 0.015, z + k, 2, 0.02, 1);
      }
  for (const d of layout.dividers)
    for (let k = -7; k <= 7; k += 2)
      b.box(k % 4 ? 0x222222 : 0xffcc00, d.x + (d.w > 1 ? k : 0), 0.12, d.z + (d.d > 1 ? k : 0),
        d.w > 1 ? 2 : d.w, 0.24, d.d > 1 ? 2 : d.d);

  layout.blocks.forEach(({ cx, cz, type }, i) => {
    const base = type === 'park' || type === 'orchard' || type === 'lake' ? 0x6fae4f : 0xcbbfa8;
    b.box(base, cx, 0.01, cz, 40, 0.06, 40);
    if (type === 'shops' || type === 'market' || type === 'flower') {
      // Four rows of shopfronts facing the four roads.
      b.box(0x8d7b68, cx, 3, cz, 24, 6, 24);
      for (let side = 0; side < 4; side++) {
        const a = (side * Math.PI) / 2, s = Math.sin(a), c = Math.cos(a);
        const at = (along, out) => [cx + c * along + s * out, cz - s * along + c * out];
        for (let k = 0; k < 3; k++) {
          const n = i * 12 + side * 3 + k, h = 5.5 + ((n * 7) % 5) * 0.8, along = -11.3 + k * 11.3;
          const [x, z] = at(along, 14);
          b.box(pick(n * 5 + i), x, h / 2, z, 11, h, 7, a);
          const [dx, dz] = at(along, 17.55);
          b.box(0x3b2f2f, dx, 1.6, dz, 6.5, 3.2, 0.15, a);
          const [ax, az] = at(along, 18.1);
          b.box(pick(n + 4), ax, 3.5, az, 10, 0.25, 1.6, a);
          const [sx, sz] = at(along, 17.6);
          addSign(sign(SIGNS[n % SIGNS.length], 9, 1.5, k % 2 ? '#1d3557' : '#b5172f', '#ffe8a3'), sx, 4.6, sz, a);
          if (n % 3 === 0) b.cyl(0x222222, x, h + 0.8, z, 1.1, 1.6); // water tank
        }
      }
    } else if (type === 'tech') {
      for (const [ox, oz, h] of [[-9, -9, 22], [9, -9, 15], [-9, 9, 13], [9, 9, 19]]) {
        const glass = [0x3d6fb4, 0x4fb3bf, 0x6c7fd1, 0x2f8f83][(i + (ox > 0) + (oz > 0) * 2) % 4];
        b.box(glass, cx + ox, h / 2, cz + oz, 15.5, h, 15.5);
        for (let y = 3; y < h; y += 3) b.box(0xdbe7ff, cx + ox, y, cz + oz, 15.7, 0.3, 15.7);
      }
      b.box(0x777f8c, cx, 1.5, cz, 33, 3, 33);
      addSign(sign('SYNERGY TECH PARK', 16, 2.4, '#101a35', '#7df9ff'), cx, 4.4, cz + 17.6, 0);
      addSign(sign('WORK FROM SCOOTER', 16, 2.4, '#101a35', '#ffd166'), cx, 4.4, cz - 17.6, Math.PI);
    } else if (type === 'museum') {
      b.box(0xe8d8b0, cx, 4, cz, 24, 8, 18);
      b.box(0xc9b48a, cx, 0.5, cz, 28, 1, 22);
      for (let k = -12; k <= 12; k += 4) for (const z of [-10, 10]) b.cyl(0xfff4d6, cx + k, 4, cz + z, 0.6, 7);
      b.box(0xd4bf94, cx, 8.3, cz, 28, 1, 22);
      b.add('ball', 0xd9822b, cx, 9.5, cz, 6, 4.5, 6);
      b.cyl(0xffd700, cx, 14.5, cz, 0.25, 2.5);
      addSign(sign('PURANA SAAMAN MUSEUM', 18, 2.4, '#5c3d2e', '#ffe8a3'), cx, 6.3, cz + 11.1, 0);
    } else if (type === 'lake') {
      b.box(0xd9cba3, cx, 0.35, cz, 30, 0.7, 30);
      b.box(0x2f9fd0, cx, 0.72, cz, 27, 0.1, 27);
      for (const [ox, oz] of [[-6, -4], [7, 5], [2, -9]]) {
        b.box(0xb5651d, cx + ox, 1.1, cz + oz, 3.5, 0.6, 1.6, ox);
        b.box(0xffffff, cx + ox, 2, cz + oz, 0.15, 1.6, 1);
      }
      addSign(sign('KALESH SAGAR JHEEL', 12, 2, '#0b525b', '#ffffff'), cx, 2, cz + 15.1, 0);
    }
  });

  for (const t of layout.trees) {
    const h = 3.2 * t.s;
    b.cyl(0x7a4a28, t.x, h / 2, t.z, 0.4, h);
    if (t.kind === 'pine') b.add('cone', 0x2d6a4f, t.x, h + 1.8, t.z, 2, 4.5, 2);
    else {
      b.add('ball', t.kind === 'mango' ? 0x3a7d2c : 0x52a447, t.x, h + 1, t.z, 2.3 * t.s, 2 * t.s, 2.3 * t.s);
      if (t.kind === 'mango')
        for (const [ox, oz] of [[1.6, 0.4], [-1.3, 1.1], [0.2, -1.8]]) b.add('ball', 0xffb000, t.x + ox, h + 0.3, t.z + oz, 0.35, 0.45, 0.35);
    }
  }
  for (const s of layout.stalls) {
    const top = s.kind === 'flower' ? 0xff4d8d : s.kind === 'veg' ? 0x43aa8b : 0xd62828;
    b.box(0x9c6b3f, s.x, 0.7, s.z, 3, 1.4, 1.6, s.ry ? Math.PI / 2 : 0);
    for (const k of [-1.3, 1.3]) b.cyl(0x555555, s.x + (s.ry ? 0 : k), 1.9, s.z + (s.ry ? k : 0), 0.08, 2.4);
    b.box(top, s.x, 3.2, s.z, 3.4, 0.25, 2.2, s.ry ? Math.PI / 2 : 0);
    const goods = s.kind === 'flower' ? [0xff9f1c, 0xff4d8d, 0xffe066] : s.kind === 'veg' ? [0xd00000, 0x70e000, 0x9d4edd] : [0xcccccc, 0x8e5a2b, 0xffffff];
    goods.forEach((c, k) => b.add('ball', c, s.x + (s.ry ? 0 : k - 1), 1.65, s.z + (s.ry ? k - 1 : 0), 0.35, 0.3, 0.35));
  }
  for (const l of layout.lamps) {
    b.cyl(0x39424e, l.x, 3.3, l.z, 0.18, 6.6);
    b.box(0xfff3b0, l.x, 6.7, l.z, 0.9, 0.4, 0.9);
  }
  // Boundary wall, skyline behind it, hoardings
  for (const s of [-1, 1]) {
    b.box(0xb56b4f, 0, 1, s * (BOUND + 1), BOUND * 2 + 4, 2, 1);
    b.box(0xb56b4f, s * (BOUND + 1), 1, 0, 1, 2, BOUND * 2 + 4);
    for (let p = -100; p <= 100; p += 17) {
      const h = 8 + ((p * p + s * 31) % 13 + 13) % 13;
      b.box(pick(p + 3), p, h / 2, s * (BOUND + 12), 14, h, 12);
      b.box(pick(p + 7), s * (BOUND + 12), h / 2, p, 12, h, 14);
    }
  }
  HOARDINGS.forEach((text, i) => {
    const side = i % 2 ? 1 : -1, along = -54 + Math.floor(i / 2) * 54, onX = i < 3;
    const x = onX ? along : side * (BOUND + 2), z = onX ? side * (BOUND + 2) : along;
    const m = sign(text, 20, 6, i % 3 ? '#ffbe0b' : '#3a0ca3', i % 3 ? '#111111' : '#ffffff');
    b.cyl(0x444444, x, 3, z, 0.4, 6);
    addSign(m, onX ? x : x - side * 0.6, 8.5, onX ? z - side * 0.6 : z, onX ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2));
  });
  root.add(b.mesh());
  return root;
}

function vehicleMesh(kind, i) {
  const b = new Builder();
  const wheels = (w, len, r) => { for (const x of [-w, w]) for (const z of [-len, len]) b.add('cyl', 0x111111, x, r, z, r, 0.4, r, 0, Math.PI / 2); };
  if (kind === 'auto') {
    b.box(0x1f7a3a, 0, 1, -0.2, 2.2, 1, 2.6);
    b.box(0x222222, 0, 1.9, -0.9, 2.1, 0.9, 1.1);
    b.box(0xffd60a, 0, 2.55, -0.3, 2.4, 0.35, 2.7);
    b.box(0xffd60a, 0, 1, 1.45, 1.2, 0.9, 0.9);
    b.box(0x9ad1ff, 0, 1.85, 0.95, 1.8, 1, 0.1);
    wheels(1, 1.1, 0.45);
  } else if (kind === 'car') {
    const c = [0xffffff, 0xc1121f, 0x457b9d, 0x6c757d][i % 4];
    b.box(c, 0, 1, 0, 2.4, 0.9, 4.4);
    b.box(c, 0, 1.9, -0.3, 2.2, 0.9, 2.4);
    b.box(0x22333b, 0, 1.9, -0.3, 2.25, 0.6, 2);
    wheels(1.15, 1.5, 0.55);
  } else {
    b.box(0xd62828, 0, 2.3, 0, 3.2, 3.2, 8.4);
    b.box(0x22333b, 0, 2.9, 0, 3.25, 1.1, 7.6);
    b.box(0xfcbf49, 0, 1.5, 0, 3.25, 0.35, 8.45);
    wheels(1.5, 2.8, 0.7);
  }
  return b.mesh();
}

function riderMesh(rider) {
  const g = new THREE.Group(), body = new THREE.Group();
  const b = new Builder();
  const c = rider.color;
  for (const z of [-0.95, 1.05]) b.add('cyl', 0x161616, 0, 0.42, z, 0.42, 0.3, 0.42, 0, Math.PI / 2);
  b.box(c, 0, 0.72, -0.55, 0.85, 0.6, 1.3);
  b.box(0x2b2b2b, 0, 1.08, -0.45, 0.6, 0.2, 1.1);
  b.box(0x444444, 0, 0.5, 0.35, 0.65, 0.18, 0.8);
  b.box(c, 0, 1.0, 0.9, 0.75, 1.1, 0.28);
  b.box(0x222222, 0, 1.7, 0.85, 1.2, 0.12, 0.12);
  b.box(0xfff3b0, 0, 1.35, 1.06, 0.3, 0.25, 0.08);
  b.box(0x999999, 0, 1.0, -1.3, 0.9, 0.1, 0.5);
  // Rider
  for (const x of [-0.25, 0.25]) {
    b.box(0x2d3a5c, x, 1.25, -0.1, 0.25, 0.25, 0.75);
    b.box(0x2d3a5c, x, 0.85, 0.3, 0.23, 0.75, 0.23);
  }
  b.box(c, 0, 1.75, -0.4, 0.75, 0.95, 0.42);
  b.add('ball', 0xc68642, 0, 2.45, -0.32, 0.32, 0.34, 0.32);
  b.add('ball', 0xffffff, 0, 2.6, -0.36, 0.4, 0.3, 0.4);
  b.box(0x222222, 0, 2.52, 0.02, 0.42, 0.12, 0.08);
  b.box(c, -0.47, 1.8, 0.15, 0.18, 0.18, 1.1);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  body.add(b.mesh(material));
  const arm = new THREE.Mesh(geo.box, lambert(c));
  arm.scale.set(0.18, 0.18, 1.1);
  arm.position.set(0.47, 1.8, 0.15);
  body.add(arm);
  g.add(body);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.4, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.05;
  g.add(shadow);
  if (!rider.isPlayer) {
    const tag = label(rider.name, '#' + rider.color.toString(16).padStart(6, '0'));
    tag.position.y = 3.6;
    g.add(tag);
  }
  g.userData = { body, arm, materials: [material, arm.material] };
  return g;
}

function parcelMesh() {
  const b = new Builder();
  b.box(0xc8913f, 0, 0, 0, 1.2, 0.9, 1.2);
  b.box(0x7a1f1f, 0, 0.01, 0, 0.22, 0.94, 1.24);
  b.box(0x7a1f1f, 0, 0.01, 0, 1.24, 0.94, 0.22);
  return b.mesh();
}

function ring(color, radius, text) {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.RingGeometry(radius - 0.8, radius, 40),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.12;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.8, radius * 0.8, 14, 24, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 7;
  const tag = label(text, '#' + color.toString(16).padStart(6, '0'));
  tag.scale.set(7, 1.75, 1);
  tag.position.y = 9;
  g.add(disc, beam, tag);
  return g;
}

function cowMesh() {
  const b = new Builder();
  b.box(0xf1ece0, 0, 1.35, 0, 1.4, 1.2, 2.6);
  b.box(0x6b4a32, 0.2, 1.7, -0.4, 1.1, 0.55, 0.9);
  b.box(0xf1ece0, 0, 2.05, 1.6, 0.8, 0.8, 0.9);
  b.box(0xd9a5a0, 0, 1.85, 2.1, 0.55, 0.4, 0.2);
  for (const x of [-0.35, 0.35]) b.add('cone', 0x8d7b68, x, 2.65, 1.55, 0.12, 0.45, 0.12);
  for (const x of [-0.5, 0.5]) for (const z of [-0.95, 0.95]) b.box(0xd8d0c0, x, 0.4, z, 0.3, 0.9, 0.3);
  return b.mesh();
}

function policeMesh() {
  const b = new Builder();
  b.box(0xf5f5f5, 0, 1.2, 0, 2.6, 1.1, 4.6);
  b.box(0x1d3557, 0, 1.2, 0, 2.65, 0.35, 4.65);
  b.box(0xc9a227, 0, 2.2, -0.5, 2.4, 1, 2.6);
  b.box(0x22333b, 0, 2.3, 0.85, 2.2, 0.7, 0.1);
  for (const x of [-1.25, 1.25]) for (const z of [-1.5, 1.5]) b.add('cyl', 0x111111, x, 0.6, z, 0.6, 0.45, 0.6, 0, Math.PI / 2);
  const g = new THREE.Group();
  g.add(b.mesh());
  const lights = [[-0.55, 0xff1a1a], [0.55, 0x1a5cff]].map(([x, color]) => {
    const m = new THREE.Mesh(geo.box, new THREE.MeshBasicMaterial({ color }));
    m.scale.set(0.8, 0.4, 0.5);
    m.position.set(x, 2.95, -0.5);
    g.add(m);
    return m;
  });
  const tag = label('POLICE', '#1d3557');
  tag.position.y = 4.4;
  g.add(tag);
  g.userData.lights = lights;
  return g;
}

const glow = (color, opacity) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry && !Object.values(geo).includes(o.geometry)) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
}

export const ZOOMS = [
  { name: 'Paas', back: 9, up: 5 },
  { name: 'Normal', back: 14, up: 8 },
  { name: 'Door', back: 24, up: 18 },
];

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.5, 600);
    this.zoom = 1;
    this.camH = 0;
    this.shake = 0;
    this.clock = 0;
    this.world = null;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x776655, 1.9);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 1.5);
    this.sun.position.set(40, 80, 25);
    this.scene.add(this.hemi, this.sun);
    this.night = false;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 78 : 62;
    this.camera.updateProjectionMatrix();
  }

  load(game) {
    if (this.world) { this.scene.remove(this.world); disposeTree(this.world); }
    const world = (this.world = new THREE.Group());
    this.game = game;
    const sky = new THREE.Color(game.route.sky);
    if (game.rain) sky.lerp(new THREE.Color(0x66707f), 0.75);
    if (this.night) sky.set(game.rain ? 0x141a28 : 0x151238);
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(sky, game.rain ? 50 : 90, game.rain ? 190 : 260);
    this.hemi.intensity = this.night ? 0.85 : game.rain ? 1.4 : 1.9;
    this.hemi.color.set(this.night ? 0x8fa0ff : 0xffffff);
    this.sun.intensity = this.night ? 0.25 : game.rain ? 0.5 : 1.5;
    world.add(buildCity(game.layout, game.route));
    this.vehicles = game.vehicles.map((v, i) => vehicleMesh(v.kind, i));
    this.riders = game.riders.map(riderMesh);
    this.parcel = parcelMesh();
    this.beacon = ring(0xff9f1c, 2.6, 'PARCEL');
    const pickup = ring(0xffd60a, 3.4, 'PICKUP');
    pickup.position.set(game.pickup.x, 0, game.pickup.z);
    pickup.children[1].visible = pickup.children[2].visible = false;
    this.zone = ring(0x06d66a, DROP_RADIUS, 'DELIVERY');
    this.zone.position.set(game.drop.x, 0, game.drop.z);
    this.zone.visible = game.mode === 'race';
    this.cows = game.cows.map(cowMesh);
    for (const h of game.potholes) {
      const hole = new THREE.Mesh(new THREE.CircleGeometry(1.7, 9), new THREE.MeshBasicMaterial({ color: 0x14100e }));
      hole.rotation.x = -Math.PI / 2;
      hole.position.set(h.x, 0.04, h.z);
      world.add(hole);
    }
    this.nitros = game.nitros.map((n) => {
      const b = new Builder();
      b.cyl(0x00e5ff, 0, 0, 0, 0.6, 1.4);
      b.cyl(0xffffff, 0, 0.9, 0, 0.3, 0.4);
      const can = b.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }));
      can.position.set(n.x, 1.4, n.z);
      return can;
    });
    world.add(...this.cows, ...this.nitros);
    this.police = policeMesh();
    this.police.visible = false;
    world.add(this.police);
    if (this.night) {
      // Light pools under streetlights, bulbs, and a headlight beam on every scooter.
      const pool = new THREE.CircleGeometry(4.5, 16), bulb = new THREE.SphereGeometry(0.55, 8, 6);
      const poolMat = glow(0xffc966, 0.17), bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff1b8 });
      for (const l of game.layout.lamps) {
        const p = new THREE.Mesh(pool, poolMat);
        p.rotation.x = -Math.PI / 2;
        p.position.set(l.x, 0.09, l.z);
        const s = new THREE.Mesh(bulb, bulbMat);
        s.position.set(l.x, 6.8, l.z);
        world.add(p, s);
      }
      const beam = new THREE.CircleGeometry(9, 8, -Math.PI / 2 - 0.35, 0.7);
      beam.rotateX(-Math.PI / 2);
      const beamMat = glow(0xfff3c4, 0.22);
      for (const m of this.riders) {
        const b = new THREE.Mesh(beam, beamMat);
        b.position.set(0, 0.11, 1.2);
        m.add(b);
      }
    }
    this.rain = null;
    if (game.rain) {
      const pts = new Float32Array(900 * 6);
      for (let i = 0; i < 900; i++) {
        const x = (Math.random() - 0.5) * 70, y = Math.random() * 30, z = (Math.random() - 0.5) * 70;
        pts.set([x, y, z, x + 0.15, y + 1.3, z], i * 6);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.55 }));
      this.rain.frustumCulled = false;
      world.add(this.rain);
    }
    this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.arrow.geometry.rotateX(Math.PI / 2);
    world.add(...this.vehicles, ...this.riders, this.parcel, this.beacon, pickup, this.zone, this.arrow);
    this.scene.add(world);
    this.camH = game.riders[0].h;
    this.first = true;
  }

  render(dt) {
    const game = this.game;
    if (!game) return;
    this.clock += dt;
    const t = this.clock;
    game.vehicles.forEach((v, i) => {
      this.vehicles[i].position.set(v.x, 0, v.z);
      this.vehicles[i].rotation.y = v.h;
    });
    game.cows.forEach((c, i) => {
      this.cows[i].position.set(c.x, 0, c.z);
      this.cows[i].rotation.y = c.h + Math.sin(t * 0.7 + i) * 0.25;
    });
    game.nitros.forEach((n, i) => {
      this.nitros[i].visible = n.wait <= 0;
      this.nitros[i].rotation.y = t * 3;
    });
    game.riders.forEach((r, i) => {
      const m = this.riders[i], u = m.userData;
      m.position.set(r.x, 0, r.z);
      m.rotation.y = r.h;
      const side = r.vx * Math.cos(r.h) - r.vz * Math.sin(r.h);
      u.body.rotation.z = THREE.MathUtils.clamp(-r.input.steer * 0.2 + side * 0.02, -0.4, 0.4) + (r.stun > 0 ? Math.sin(t * 40) * 0.2 : 0);
      if (r.fall > 0) u.body.rotation.z = 1.35 * Math.min(1, r.fall * 2.5, (1.3 - r.fall) * 6);
      u.body.rotation.x = r.boost > 0 ? -0.18 : 0;
      const p = r.punchAnim > 0 ? Math.sin((r.punchAnim / 0.3) * Math.PI) : 0;
      u.arm.scale.z = 1.1 + p * 2;
      u.arm.position.set(0.47 + p * 0.35, 1.8, 0.15 + p * 1.2);
      const ghost = r.ghost > 0;
      for (const mat of u.materials) {
        if (mat.transparent !== ghost) { mat.transparent = ghost; mat.needsUpdate = true; }
        mat.opacity = ghost ? 0.35 + 0.2 * Math.sin(t * 14) : 1;
        mat.emissive.setHex(ghost ? 0xaa44ff : 0);
        mat.emissiveIntensity = 0.5;
      }
    });

    const p = game.parcel;
    if (p.carrier === null) {
      this.parcel.position.set(p.x, 1.1 + Math.sin(t * 4) * 0.25, p.z);
      this.parcel.rotation.y = t * 2;
      this.parcel.scale.setScalar(1.3);
    } else {
      const r = game.riders[p.carrier];
      this.parcel.position.set(r.x - Math.sin(r.h) * 1.3, 1.6, r.z - Math.cos(r.h) * 1.3);
      this.parcel.rotation.y = r.h;
      this.parcel.scale.setScalar(1);
    }
    this.beacon.position.set(p.x, 0, p.z);
    this.beacon.visible = p.carrier !== 0;
    this.beacon.children[0].visible = p.carrier === null;

    const me = game.riders[0];
    const goal = p.carrier === 0 && game.mode === 'race' ? game.drop : p;
    this.arrow.visible = !(p.carrier === 0 && game.mode !== 'race');
    const ang = Math.atan2(goal.x - me.x, goal.z - me.z);
    this.arrow.position.set(me.x + Math.sin(ang) * 3.2, 3.6, me.z + Math.cos(ang) * 3.2);
    this.arrow.rotation.y = ang;
    this.arrow.material.color.setHex(p.carrier === 0 ? 0x06d66a : 0xff9f1c);

    const cop = game.police;
    this.police.visible = !!cop?.active;
    if (cop?.active) {
      this.police.position.set(cop.x, 0, cop.z);
      this.police.rotation.y = cop.h;
      const flip = Math.floor(t * 7) % 2 === 0;
      this.police.userData.lights[0].visible = flip;
      this.police.userData.lights[1].visible = !flip;
    }
    if (this.rain) {
      const a = this.rain.geometry.attributes.position;
      for (let i = 0; i < a.count; i += 2) {
        let y = a.getY(i) - 34 * dt;
        if (y < 0) y += 30;
        a.setY(i, y);
        a.setY(i + 1, y + 1.3);
      }
      a.needsUpdate = true;
      this.rain.position.set(me.x, 0, me.z);
    }
    this.follow(me, dt);
    this.renderer.render(this.scene, this.camera);
  }

  follow(me, dt) {
    const z = ZOOMS[this.zoom];
    const ease = this.first ? 1 : 1 - Math.exp(-5 * dt);
    this.camH += Math.atan2(Math.sin(me.h - this.camH), Math.cos(me.h - this.camH)) * ease;
    const sx = -Math.sin(this.camH), sz = -Math.cos(this.camH);
    // Pull the camera in if a building is between it and the rider.
    let back = z.back;
    for (let d = 2; d <= z.back; d += 1) {
      const x = me.x + sx * d, zz = me.z + sz * d, y = 2 + (z.up - 2) * (d / z.back);
      if (this.game.layout.boxes.some((b) => x > b.x0 - 0.6 && x < b.x1 + 0.6 && zz > b.z0 - 0.6 && zz < b.z1 + 0.6 && y < b.h + 0.6 && b.x1 - b.x0 > 3)) {
        back = Math.max(3.5, d - 1);
        break;
      }
    }
    const up = z.up + (z.back - back) * 0.35;
    const want = new THREE.Vector3(me.x + sx * back, up, me.z + sz * back);
    this.camera.position.lerp(want, this.first ? 1 : 1 - Math.exp(-9 * dt));
    this.shake = Math.max(0, this.shake - dt * 2);
    this.camera.position.x += (Math.random() - 0.5) * this.shake;
    this.camera.position.y += (Math.random() - 0.5) * this.shake;
    this.camera.lookAt(me.x - sx * 5, 1.5, me.z - sz * 5);
    this.first = false;
  }
}
