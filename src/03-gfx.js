
// ============================================================ renderer & scene
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight, false);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(S.set.fov, innerWidth / innerHeight, 0.02, 180);
camera.rotation.order = 'YXZ';
scene.add(camera);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const hemi = new THREE.HemisphereLight(0xffffff, 0x9aa4bc, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.3);
sun.position.set(4, 10, 6);
scene.add(sun);
window.addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ============================================================ materials & helpers
const MATS = new Map();
function M(color, o = {}) {
  const key = color + '|' + (o.r ?? '') + '|' + (o.m ?? '') + '|' + (o.e ?? '') + '|' + (o.ds ? 1 : 0) + '|' + (o.t ?? '') + '|' + (o.flat === false ? 0 : 1) + '|' + (o.ei ?? '');
  let m = MATS.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({
    color, roughness: o.r ?? 0.7, metalness: o.m ?? 0, flatShading: o.flat !== false,
    emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1, side: o.ds ? THREE.DoubleSide : THREE.FrontSide,
    transparent: o.t !== undefined, opacity: o.t ?? 1,
  });
  MATS.set(key, m);
  return m;
}
const BM = (color, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: o.t !== undefined, opacity: o.t ?? 1, side: o.ds ? THREE.DoubleSide : THREE.FrontSide, depthWrite: o.dw ?? true });
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
const GEO = {};
const geo = (key, make) => GEO[key] || (GEO[key] = make());
const BOX = (w, h, d) => geo('b' + w + '_' + h + '_' + d, () => new THREE.BoxGeometry(w, h, d));
const CYL = (a, b, h, s = 8) => geo('c' + a + '_' + b + '_' + h + '_' + s, () => new THREE.CylinderGeometry(a, b, h, s));
const ICO = (r, d = 0) => geo('i' + r + '_' + d, () => new THREE.IcosahedronGeometry(r, d));
const SPH = (r, w = 10, h = 7) => geo('s' + r + '_' + w + '_' + h, () => new THREE.SphereGeometry(r, w, h));

function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  return t;
}
function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, f);
  return '#' + c.getHexString();
}
const checkerTex = (a, b, rx, ry) => canvasTex(128, 128, (g, w) => {
  const s = w / 2;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? b : a; g.fillRect(i * s, j * s, s, s); }
  g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 3;
  for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, w); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
}, rx, ry);
const tileTex = (col, n, rx, ry) => canvasTex(256, 256, (g, w) => {
  const s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = shade(col, rand(-0.035, 0.035)); g.fillRect(i * s, j * s, s, s); }
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3;
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, w); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.12)';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) g.fillRect(i * s + 4, j * s + 4, s * 0.35, 3);
}, rx, ry);
const grassTex = (a, b, rx, ry) => canvasTex(128, 128, (g, w) => {
  g.fillStyle = a; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 500; i++) { g.fillStyle = Math.random() < 0.5 ? b : shade(a, -0.06); g.fillRect(Math.random() * w, Math.random() * w, 2, 5); }
}, rx, ry);
function textPlane(text, color, w, h, font = '900 64px Unbounded, sans-serif', rot = 0) {
  const t = canvasTex(512, 128, (g) => {
    g.translate(256, 64); g.rotate(rot);
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 64; while (g.measureText(text).width > 480 && size > 18) { size -= 4; g.font = font.replace(/\d+px/, size + 'px'); }
    g.fillStyle = color; g.fillText(text, 0, 0);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
}

// ============================================================ toilets
const BOWL_PTS = [[0.15, 0.28], [0.24, 0.37], [0.27, 0.45], [0.255, 0.485], [0.2, 0.46], [0.15, 0.38], [0.08, 0.315], [0.0, 0.305]];
const bowlGeo = () => geo('bowl', () => new THREE.LatheGeometry(BOWL_PTS.map(([r, y]) => new THREE.Vector2(r, y)), 12));
function buildToilet(kind, loc, scale = 1) {
  const g = new THREE.Group();
  const gold = kind === 'gold', space = kind === 'space';
  const pc = loc.porc;
  const porc = M(pc, { r: gold ? 0.2 : space ? 0.3 : 0.14, m: gold ? 1 : space ? 0.6 : 0, e: gold ? 0x2a1a00 : 0 });
  const porcD = M(pc, { r: gold ? 0.2 : space ? 0.3 : 0.14, m: gold ? 1 : space ? 0.6 : 0, e: gold ? 0x2a1a00 : 0, ds: true });
  const seatM = M(loc.seat, { r: 0.35, m: gold ? 0.2 : 0 });
  const chrome = M(0xdde4ee, { r: 0.15, m: 1 });
  if (kind === 'squat') {
    mesh(BOX(0.64, 0.08, 0.86), porc, 0, 0.04, 0, g);
    const hole = mesh(CYL(0.1, 0.1, 0.02, 10), M(0x101318), 0, 0.075, -0.1, g); hole.scale.z = 1.6;
    mesh(BOX(0.13, 0.025, 0.28), porc, -0.18, 0.09, 0.16, g);
    mesh(BOX(0.13, 0.025, 0.28), porc, 0.18, 0.09, 0.16, g);
    mesh(BOX(0.42, 0.26, 0.18), M(0x2b6e3a, { r: 0.5 }), 0, 1.95, -0.36, g);
    mesh(CYL(0.025, 0.025, 1.9, 6), chrome, 0, 0.98, -0.4, g);
    mesh(CYL(0.006, 0.006, 0.6, 4), chrome, 0.15, 1.55, -0.3, g);
    mesh(SPH(0.03, 6, 4), M(0x222222), 0.15, 1.24, -0.3, g);
  } else {
    const ped = mesh(CYL(0.15, 0.2, 0.3, 9), porc, 0, 0.15, 0.0, g); ped.scale.z = 1.25;
    const bowl = mesh(bowlGeo(), porcD, 0, 0, 0.05, g); bowl.scale.z = 1.2;
    const water = mesh(geo('water', () => new THREE.CircleGeometry(0.1, 10)), M(gold ? 0x8fe3ff : 0x7fc6e8, { r: 0.05, m: 0.1, t: 0.85 }), 0, 0.325, 0.05, g);
    water.rotation.x = -Math.PI / 2; water.scale.y = 1.2;
    const seat = mesh(geo('seat', () => new THREE.TorusGeometry(0.222, 0.03, 5, 16)), seatM, 0, 0.5, 0.05, g);
    seat.rotation.x = Math.PI / 2; seat.scale.y = 1.2;
    const lid = mesh(CYL(0.21, 0.21, 0.02, 14), seatM, 0, 0.76, -0.215, g);
    lid.rotation.x = Math.PI / 2 - 0.12; lid.scale.z = 1.12;
    mesh(BOX(0.5, 0.38, 0.2), porc, 0, 0.74, -0.34, g);
    mesh(BOX(0.54, 0.05, 0.24), porc, 0, 0.955, -0.34, g);
    mesh(CYL(0.035, 0.035, 0.02, 10), chrome, 0, 0.985, -0.34, g);
    mesh(BOX(0.12, 0.2, 0.12), porc, 0, 0.5, -0.24, g);
    if (space) {
      const ring = mesh(geo('ring', () => new THREE.TorusGeometry(0.27, 0.025, 5, 14)), M(0xff6a00, { r: 0.4 }), 0, 0.74, -0.34, g);
      ring.scale.set(1, 0.7, 0.45);
      const hose = mesh(CYL(0.04, 0.04, 0.7, 8), M(0x5a6a85, { r: 0.5, m: 0.5 }), 0.32, 0.6, -0.2, g);
      hose.rotation.z = 0.5;
      mesh(BOX(0.06, 0.12, 0.02), M(0x00ff9d, { e: 0x00ff9d }), -0.15, 0.82, -0.235, g);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

// stain placement in toilet-local space -> {p, n, s, z}
function stainSpot(kind, k, rnd) {
  const r = rnd;
  const up = [0, 1, 0];
  if (kind === 'squat') {
    if (k === 'pee' || r() < 0.3) { const a = (r() - 0.5) * 2.4, d = 0.5 + r() * 0.3; return { p: [Math.sin(a) * d, 0.012, 0.1 + Math.cos(a) * d], n: up }; }
    let x = (r() - 0.5) * 0.5, z = (r() - 0.5) * 0.7;
    if (Math.abs(x) < 0.11 && z < 0.05) x = x < 0 ? -0.14 : 0.14;
    return { p: [x, 0.085, z], n: up };
  }
  const zone = k === 'turd' ? 'water' : k === 'pee' ? (r() < 0.75 ? 'floor' : 'seat') : k === 'gum' ? (r() < 0.6 ? 'seat' : 'bowl') : k === 'mold' ? (r() < 0.6 ? 'bowl' : 'tank') : (() => { const q = r(); return q < 0.62 ? 'bowl' : q < 0.8 ? 'seat' : q < 0.92 ? 'floor' : 'tank'; })();
  if (zone === 'water') return { p: [(r() - 0.5) * 0.05, 0.33, 0.05 + (r() - 0.5) * 0.05], n: up };
  if (zone === 'seat') { const a = r() * TAU; return { p: [0.222 * Math.cos(a), 0.528, 0.05 + 0.222 * 1.2 * Math.sin(a)], n: up }; }
  if (zone === 'floor') { const a = (r() - 0.5) * 2.4, d = 0.45 + r() * 0.35; return { p: [Math.sin(a) * d, 0.012, 0.05 + Math.cos(a) * d], n: up }; }
  if (zone === 'tank') return { p: [(r() - 0.5) * 0.36, 0.6 + r() * 0.25, -0.235], n: [0, 0, 1] };
  // bowl: interpolate inner profile
  const prof = [[0.19, 0.445], [0.15, 0.38], [0.095, 0.322]];
  const t = r() * 2, i = Math.min(1, Math.floor(t)), f = t - i;
  const rr = lerp(prof[i][0], prof[i + 1][0], f), yy = lerp(prof[i][1], prof[i + 1][1], f);
  const a = r() * TAU, c = Math.cos(a), s = Math.sin(a);
  const n = new THREE.Vector3(-c * 0.75, 0.65, -s * 0.75).normalize();
  return { p: [rr * c, yy, 0.05 + rr * s * 1.2], n: [n.x, n.y, n.z] };
}

// ============================================================ stain meshes
const UPV = new THREE.Vector3(0, 1, 0);
function buildStain(st) {
  const d = STAIN[st.k];
  const mat = M(d.col, { r: d.metal ? 0.25 : 0.5, m: d.metal ? 1 : 0, e: d.glow || 0, t: st.k === 'pee' ? 0.82 : undefined });
  let m;
  if (st.k === 'turd') {
    m = new THREE.Group();
    [[1, 0], [0.72, 0.62], [0.45, 1.08]].forEach(([sc, y]) => { const b = mesh(ICO(1, 0), mat, 0, y, 0, m); b.scale.set(sc, sc * 0.7, sc); b.rotation.y = y * 3; });
  } else if (d.flat) m = new THREE.Mesh(geo('puddle', () => new THREE.CylinderGeometry(1, 1, 0.015, 9)), mat);
  else m = new THREE.Mesh(ICO(1, 0), mat);
  m.position.set(st.p[0], st.p[1], st.p[2]);
  const n = new THREE.Vector3(st.n[0], st.n[1], st.n[2]);
  m.quaternion.setFromUnitVectors(UPV, n);
  m.rotateY(((st.id * 2.399) % 1) * TAU);
  if (st.k === 'turd') m.userData.base = new THREE.Vector3(st.s, st.s, st.s);
  else if (d.flat) m.userData.base = new THREE.Vector3(st.s, 1, st.s);
  else m.userData.base = new THREE.Vector3(st.s, st.s * 0.5, st.s);
  m.scale.copy(m.userData.base);
  return m;
}

// ============================================================ forks
function buildFork(idx) {
  const f = FORKS[idx];
  const g = new THREE.Group();
  const em = f.golden ? 0x5a3c00 : 0;
  const metal = M(f.color, { r: f.metal > 0.5 ? 0.2 : 0.45, m: f.metal, e: em });
  const hm = M(f.handle, { r: 0.35, m: f.handle === f.color ? f.metal : 0.15, e: em });
  const L = f.len;
  if (f.id === 'pitch') {
    const h = mesh(CYL(0.014, 0.016, 0.95, 6), hm, 0, 0, -0.32, g); h.rotation.x = Math.PI / 2;
    mesh(BOX(0.17, 0.02, 0.025), metal, 0, 0, -0.8, g);
    for (const x of [-0.075, 0, 0.075]) { const p = mesh(BOX(0.012, 0.012, 0.24), metal, x, 0.01, -0.93, g); p.rotation.x = 0.08; }
    g.userData.tip = -1.05;
    return g;
  }
  mesh(BOX(0.026, 0.012, 0.2 * L), hm, 0, 0, -0.02 * L, g);
  mesh(BOX(0.018, 0.009, 0.06 * L), metal, 0, 0.002, -0.15 * L, g);
  const n = f.prongs, w = f.id === 'trident' ? 0.075 : n === 2 ? 0.028 : 0.044;
  mesh(BOX(w, 0.009, 0.03), metal, 0, 0.004, -0.195 * L, g);
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : -w / 2 + 0.004 + (i * (w - 0.008)) / (n - 1);
    const len = f.id === 'trident' ? 0.13 : 0.085;
    mesh(BOX(0.006, 0.006, len), metal, x, 0.006, -0.195 * L - 0.012 - len / 2, g);
    if (f.barbs) { const b = mesh(geo('barb', () => new THREE.ConeGeometry(0.012, 0.03, 4)), metal, x, 0.006, -0.195 * L - 0.02 - len, g); b.rotation.x = -Math.PI / 2; }
  }
  if (f.id === 'swiss') { mesh(BOX(0.03, 0.016, 0.06), M(0xffffff), 0, 0.006, 0.0, g); }
  if (f.golden) { const gem = mesh(ICO(0.012, 0), M(0xff2e88, { r: 0.1, m: 0.3, e: 0x550022 }), 0, 0.01, 0.04, g); gem.scale.y = 0.6; }
  g.userData.tip = -0.195 * L - 0.12;
  return g;
}
function forkSVG(f, big) {
  const c = '#' + f.color.toString(16).padStart(6, '0'), h = '#' + f.handle.toString(16).padStart(6, '0');
  const n = f.prongs, pr = [];
  const w = f.id === 'trident' || f.id === 'pitch' ? 22 : n === 2 ? 8 : 16;
  for (let i = 0; i < n; i++) { const x = 22 - w / 2 + (n === 1 ? w / 2 : (i * w) / (n - 1)) - 1.5; pr.push(`<rect x="${x}" y="2" width="3" height="${f.id === 'trident' ? 26 : 20}" rx="1.5" fill="${c}"/>`); }
  const handleLen = f.id === 'pitch' ? 90 : 46 + (f.len - 1) * 30;
  return `<svg viewBox="0 0 44 ${big ? 230 : 110}" ${big ? '' : 'preserveAspectRatio="xMidYMin meet"'}><g>${pr.join('')}<path d="M${22 - w / 2 - 1.5} 20h${w + 3}v3c0 5-3 8-6 9v4h-${w > 8 ? w - 9 : 3}v-4c-3-1-${w > 8 ? 6 : 3}-4-${w > 8 ? 6 : 3}-9z" fill="${c}"/><rect x="19" y="34" width="6" height="${Math.min(70, handleLen)}" rx="3" fill="${h}"/></g></svg>`;
}

// ============================================================ hats
function buildHat(id) {
  const g = new THREE.Group();
  if (id === 'roll') {
    mesh(CYL(0.12, 0.12, 0.2, 12), M(0xffffff, { r: 0.9 }), 0, 0.08, 0, g);
    mesh(CYL(0.045, 0.045, 0.205, 8), M(0x9b7a52), 0, 0.08, 0, g);
    const tail = mesh(BOX(0.1, 0.25, 0.005), M(0xffffff, { r: 0.9 }), 0.0, -0.02, 0.122, g); tail.rotation.x = 0.15;
  } else if (id === 'plunger') {
    mesh(geo('cup', () => new THREE.SphereGeometry(0.17, 10, 5, 0, TAU, 0, Math.PI / 2)), M(0xd81e2c, { r: 0.4 }), 0, -0.04, 0, g);
    mesh(CYL(0.022, 0.022, 0.55, 6), M(0x9b6a3c), 0, 0.36, 0, g);
  } else if (id === 'cap') {
    mesh(geo('capd', () => new THREE.SphereGeometry(0.21, 10, 5, 0, TAU, 0, Math.PI / 2)), M(0x1f5fd1), 0, -0.04, 0, g);
    mesh(BOX(0.26, 0.02, 0.16), M(0x1f5fd1), 0, -0.03, 0.2, g);
    mesh(BOX(0.1, 0.06, 0.01), M(0xffc928), 0, 0.06, 0.2, g);
  } else if (id === 'bucket') {
    mesh(CYL(0.16, 0.22, 0.28, 10), M(0x9aa4b0, { r: 0.3, m: 0.8 }), 0, 0.08, 0, g);
    const hd = mesh(geo('bh', () => new THREE.TorusGeometry(0.2, 0.008, 4, 12, Math.PI)), M(0x555555), 0, 0.0, 0, g); hd.rotation.y = Math.PI / 2;
  } else if (id === 'party') {
    mesh(geo('cone', () => new THREE.ConeGeometry(0.12, 0.36, 8)), M(0xff2e88), 0, 0.14, 0, g);
    mesh(SPH(0.04, 6, 4), M(0xffc928), 0, 0.34, 0, g);
  } else if (id === 'duck') {
    const b = mesh(SPH(0.12, 8, 6), M(0xffd400, { r: 0.3 }), 0, 0.06, 0, g); b.scale.set(1, 0.8, 1.3);
    mesh(SPH(0.075, 8, 6), M(0xffd400, { r: 0.3 }), 0, 0.17, 0.08, g);
    mesh(BOX(0.06, 0.02, 0.06), M(0xff7a00), 0, 0.16, 0.16, g);
    mesh(SPH(0.012, 4, 3), M(0x111111), 0.04, 0.2, 0.13, g); mesh(SPH(0.012, 4, 3), M(0x111111), -0.04, 0.2, 0.13, g);
  } else if (id === 'crown') {
    mesh(geo('crownr', () => new THREE.CylinderGeometry(0.17, 0.17, 0.1, 10, 1, true)), M(0xf6fbff, { r: 0.12, ds: true }), 0, 0.03, 0, g);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const s = mesh(geo('cone2', () => new THREE.ConeGeometry(0.035, 0.1, 4)), M(0xf6fbff, { r: 0.12 }), Math.cos(a) * 0.16, 0.12, Math.sin(a) * 0.16, g); mesh(ICO(0.02, 0), M(0xffc928, { m: 1, r: 0.2 }), s.position.x * 1.05, 0.04, s.position.z * 1.05, g); }
  } else if (id === 'halo') {
    const h = mesh(geo('halo', () => new THREE.TorusGeometry(0.17, 0.022, 6, 18)), M(0xffd54a, { e: 0xffb300, r: 0.3, m: 1 }), 0, 0.28, 0, g);
    h.rotation.x = Math.PI / 2;
  }
  return g;
}

// ============================================================ avatars
function buildAvatar(o) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const shirt = M(o.shirt), pants = M(o.pants), skin = M(o.skin, { r: 0.6 }), glove = M(o.glove, { r: 0.35 });
  const torso = mesh(CYL(0.23, 0.27, 0.62, 8), shirt, 0, 1.05, 0, body);
  if (o.player) { mesh(BOX(0.34, 0.3, 0.06), pants, 0, 1.02, 0.22, body); mesh(BOX(0.05, 0.3, 0.05), pants, 0.12, 1.25, 0.2, body); mesh(BOX(0.05, 0.3, 0.05), pants, -0.12, 1.25, 0.2, body); }
  const head = mesh(ICO(0.2, 1), skin, 0, 1.57, 0, body);
  const pupils = [];
  for (const sx of [-1, 1]) {
    mesh(SPH(o.player ? 0.065 : 0.055, 8, 6), M(0xffffff, { r: 0.3 }), sx * 0.08, 1.62, 0.16, body);
    const p = mesh(SPH(0.03, 6, 4), M(0x111111), sx * 0.08, 1.62, 0.215, body);
    pupils.push(p);
  }
  mesh(SPH(0.04, 6, 4), skin, 0, 1.55, 0.2, body);
  if (o.hair !== undefined && o.hair >= 0) {
    const hc = M([0x2b1a0e, 0xd9a441, 0x111111, 0xb8b8b8, 0xc2410c][o.hair % 5]);
    if (o.hair % 3 === 0) { const h = mesh(geo('hair', () => new THREE.SphereGeometry(0.21, 9, 5, 0, TAU, 0, Math.PI / 2.2)), hc, 0, 1.6, -0.01, body); h.rotation.x = -0.25; }
    else if (o.hair % 3 === 1) mesh(BOX(0.36, 0.1, 0.3), hc, 0, 1.75, -0.04, body);
  }
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.11, 0.74, 0); legR.position.set(0.11, 0.74, 0);
  for (const L of [legL, legR]) { mesh(BOX(0.15, 0.68, 0.17), pants, 0, -0.34, 0, L); mesh(BOX(0.16, 0.08, 0.26), M(0x1a1a22), 0, -0.68, 0.04, L); body.add(L); }
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.3, 1.3, 0); armR.position.set(0.3, 1.3, 0);
  for (const A of [armL, armR]) { mesh(BOX(0.1, 0.52, 0.11), shirt, 0, -0.26, 0, A); mesh(SPH(0.075, 7, 5), glove, 0, -0.55, 0, A); body.add(A); }
  const hatSlot = new THREE.Group(); hatSlot.position.set(0, 1.74, 0); body.add(hatSlot);
  const forkSlot = new THREE.Group(); forkSlot.position.set(0, -0.56, 0.02); forkSlot.rotation.x = -Math.PI / 2; forkSlot.scale.setScalar(1.7); armR.add(forkSlot);
  const shadow = mesh(geo('shadow', () => new THREE.CircleGeometry(0.34, 12)), BM(0x000000, { t: 0.25, dw: false }), 0, 0.015, 0, g);
  shadow.rotation.x = -Math.PI / 2;
  return { g, body, torso, head, legL, legR, armL, armR, hatSlot, forkSlot, pupils, hat: null, fork: -1 };
}
function setAvatarHat(av, id) {
  if (av.hatId === id) return;
  av.hatId = id;
  av.hatSlot.clear();
  if (id && id !== 'none') av.hatSlot.add(buildHat(id));
}
function setAvatarFork(av, idx) {
  if (av.fork === idx) return;
  av.fork = idx;
  av.forkSlot.clear();
  if (idx >= 0) av.forkSlot.add(buildFork(idx));
}
function poseAvatar(av, a, t, dt) {
  // a: {move 0..1, sit, scrub, shake, wave}
  const sw = Math.sin(t * 9) * 0.65 * a.move;
  if (a.sit) {
    av.legL.rotation.x = av.legR.rotation.x = -1.45;
    av.body.position.y = -0.3 + (a.shake ? Math.sin(t * 40) * 0.012 : 0);
    av.armL.rotation.x = -0.5; av.armR.rotation.x = -0.5;
    av.armL.rotation.z = 0.2; av.armR.rotation.z = -0.2;
    av.body.rotation.x = a.shake ? 0.15 : 0.05;
  } else {
    av.body.position.y = Math.abs(Math.sin(t * 9)) * 0.05 * a.move;
    av.body.rotation.x = 0;
    av.legL.rotation.x = sw; av.legR.rotation.x = -sw;
    av.armL.rotation.x = -sw * 0.8; av.armL.rotation.z = 0.08;
    if (a.scrub) { av.armR.rotation.x = -1.35 + Math.sin(t * 34) * 0.35; av.armR.rotation.z = -0.1; }
    else if (a.wave) { av.armR.rotation.x = -2.8; av.armR.rotation.z = -0.3 + Math.sin(t * 12) * 0.4; }
    else { av.armR.rotation.x = sw * 0.8; av.armR.rotation.z = -0.08; }
  }
  for (const p of av.pupils) { p.position.x = p.userData.x ?? (p.userData.x = p.position.x); p.position.x = p.userData.x + Math.sin(t * 3 + p.userData.x * 50) * 0.012; }
}

// ============================================================ fork-bot (robot vacuum)
function buildBot(color) {
  const g = new THREE.Group();
  mesh(CYL(0.22, 0.24, 0.1, 12), M(0x2a2f3a, { r: 0.35, m: 0.4 }), 0, 0.07, 0, g);
  const top = mesh(CYL(0.2, 0.2, 0.02, 12), M(new THREE.Color(color).getHex(), { r: 0.3 }), 0, 0.13, 0, g);
  top.scale.set(0.7, 1, 0.7);
  mesh(BOX(0.03, 0.02, 0.01), M(0x00ffa0, { e: 0x00ffa0 }), -0.06, 0.12, 0.215, g);
  mesh(BOX(0.03, 0.02, 0.01), M(0x00ffa0, { e: 0x00ffa0 }), 0.06, 0.12, 0.215, g);
  const arm = new THREE.Group(); arm.position.set(0, 0.14, 0.1); g.add(arm);
  mesh(BOX(0.025, 0.025, 0.3), M(0x9aa4b0, { m: 0.8, r: 0.3 }), 0, 0, -0.15 + 0.15, arm).position.z = 0.15;
  const f = buildFork(0); f.scale.setScalar(1.2); f.rotation.y = Math.PI; f.position.z = 0.3; arm.add(f);
  arm.rotation.x = -0.5;
  const shadow = mesh(geo('shadow', () => new THREE.CircleGeometry(0.34, 12)), BM(0x000000, { t: 0.25, dw: false }), 0, 0.012, 0, g);
  shadow.rotation.x = -Math.PI / 2; shadow.scale.setScalar(0.75);
  g.userData.arm = arm;
  return g;
}
function buildRoll() {
  const g = new THREE.Group();
  const r = mesh(CYL(0.06, 0.06, 0.11, 10), M(0xffffff, { r: 0.9 }), 0, 0, 0, g);
  mesh(CYL(0.022, 0.022, 0.112, 6), M(0x9b7a52), 0, 0, 0, g);
  r.rotation.z = 0;
  return g;
}

// ============================================================ particles
class Particles {
  constructor(max, transparent, geom) {
    this.max = max; this.i = 0;
    this.mat = new THREE.MeshBasicMaterial({ transparent: !!transparent, opacity: transparent ? 0.28 : 1, depthWrite: !transparent });
    this.mesh = new THREE.InstancedMesh(geom || BOX(1, 1, 1), this.mat, max);
    this.mesh.frustumCulled = false;
    this.a = new Float32Array(max * 12); // px py pz vx vy vz life maxLife size grav drag spin
    const c = new THREE.Color(1, 1, 1), m = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let k = 0; k < max; k++) { this.mesh.setColorAt(k, c); this.mesh.setMatrixAt(k, m); }
    this.dummy = new THREE.Object3D();
    this.col = new THREE.Color();
    scene.add(this.mesh);
  }
  spawn(x, y, z, vx, vy, vz, color, size, life, grav = -9, drag = 0.985) {
    const k = this.i; this.i = (this.i + 1) % this.max;
    const a = this.a, o = k * 12;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = vx; a[o + 4] = vy; a[o + 5] = vz;
    a[o + 6] = life; a[o + 7] = life; a[o + 8] = size; a[o + 9] = grav; a[o + 10] = drag; a[o + 11] = rand(-8, 8);
    this.mesh.setColorAt(k, this.col.set(color));
    this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    const a = this.a, d = this.dummy;
    for (let k = 0; k < this.max; k++) {
      const o = k * 12;
      if (a[o + 6] <= 0) { if (a[o + 7] > 0) { a[o + 7] = 0; d.scale.setScalar(0); d.updateMatrix(); this.mesh.setMatrixAt(k, d.matrix); } continue; }
      a[o + 6] -= dt;
      a[o + 4] += a[o + 9] * dt;
      const dr = Math.pow(a[o + 10], dt * 60);
      a[o + 3] *= dr; a[o + 4] *= dr; a[o + 5] *= dr;
      a[o] += a[o + 3] * dt; a[o + 1] += a[o + 4] * dt; a[o + 2] += a[o + 5] * dt;
      if (a[o + 1] < 0.01) { a[o + 1] = 0.01; a[o + 4] *= -0.35; a[o + 3] *= 0.7; a[o + 5] *= 0.7; }
      const f = a[o + 6] / a[o + 7];
      const s = a[o + 8] * (a[o + 9] > 0 ? 0.5 + (1 - f) : Math.min(1, f * 2.5));
      d.position.set(a[o], a[o + 1], a[o + 2]);
      d.rotation.set(a[o + 11] * (1 - f), a[o + 11] * 0.7 * (1 - f), 0);
      d.scale.setScalar(Math.max(0.0001, s));
      d.updateMatrix();
      this.mesh.setMatrixAt(k, d.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const PFX = new Particles(900, false);
const CLOUD = new Particles(220, true, ICO(1, 0));
function burst(p, color, n, sp = 2.5, size = 0.035, life = 0.7, up = 1.5) {
  for (let i = 0; i < n; i++) PFX.spawn(p.x, p.y, p.z, rand(-sp, sp), rand(0, sp) + up, rand(-sp, sp), color, size * rand(0.6, 1.3), life * rand(0.6, 1.2));
}
function sparkle(p, n = 18, color = 0xffffff) {
  for (let i = 0; i < n; i++) PFX.spawn(p.x + rand(-0.3, 0.3), p.y + rand(0, 0.5), p.z + rand(-0.3, 0.3), rand(-0.6, 0.6), rand(0.8, 2.6), rand(-0.6, 0.6), i % 3 ? color : 0xffe066, rand(0.02, 0.05), rand(0.6, 1.2), -1.5, 0.97);
}
function stinkPuff(p, big) {
  CLOUD.spawn(p.x + rand(-0.2, 0.2), p.y + rand(0, 0.2), p.z + rand(-0.2, 0.2), rand(-0.15, 0.15), rand(0.25, 0.6), rand(-0.15, 0.15), pick([0x7cc22a, 0x9be04a, 0x5f9e1c]), big ? rand(0.1, 0.18) : rand(0.04, 0.08), rand(1.4, 2.4), 0.05, 0.99);
}

// ============================================================ DOM labels, popups, markers
const LAB_EL = $('#labels');
const _lp = new THREE.Vector3();
function makeLabel(cls, name) {
  const d = document.createElement('div');
  d.className = 'lab ' + (cls || '');
  const bub = document.createElement('span'); bub.className = 'bub'; bub.hidden = true;
  const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = name || '';
  d.append(bub, nm);
  LAB_EL.appendChild(d);
  return { d, nm, bub, bubT: 0 };
}
function labelSay(l, text, sec = 3.5) { l.bub.textContent = text; l.bub.hidden = false; l.bubT = sec; }
function placeLabel(l, pos, maxD, dt) {
  if (l.bubT > 0) { l.bubT -= dt; if (l.bubT <= 0) l.bub.hidden = true; }
  _lp.copy(pos);
  const dist = camera.position.distanceTo(_lp);
  _lp.project(camera);
  if (_lp.z > 1 || dist > maxD || Math.abs(_lp.x) > 1.2 || Math.abs(_lp.y) > 1.2) { if (l.vis !== false) { l.d.style.display = 'none'; l.vis = false; } return; }
  if (l.vis !== true) { l.d.style.display = ''; l.vis = true; }
  const x = (_lp.x * 0.5 + 0.5) * innerWidth, y = (-_lp.y * 0.5 + 0.5) * innerHeight;
  const sc = clamp(6 / dist, 0.55, 1.1);
  l.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${sc.toFixed(2)})`;
}
function removeLabel(l) { l && l.d.remove(); }
const POPS = [];
function popup(text, pos, cls = '', life = 1.1) {
  if (POPS.length > 40) { const o = POPS.shift(); o.d.remove(); }
  const d = document.createElement('div');
  d.className = 'pop ' + cls; d.textContent = text;
  LAB_EL.appendChild(d);
  POPS.push({ d, p: pos.clone(), t: 0, life, vx: rand(-0.3, 0.3) });
}
function updatePops(dt) {
  for (let i = POPS.length - 1; i >= 0; i--) {
    const o = POPS[i];
    o.t += dt; o.p.y += dt * 0.9; o.p.x += o.vx * dt;
    if (o.t >= o.life) { o.d.remove(); POPS.splice(i, 1); continue; }
    _lp.copy(o.p).project(camera);
    if (_lp.z > 1) { o.d.style.opacity = 0; continue; }
    const x = (_lp.x * 0.5 + 0.5) * innerWidth, y = (-_lp.y * 0.5 + 0.5) * innerHeight;
    const k = o.t / o.life, sc = o.t < 0.12 ? 0.6 + o.t * 4 : 1;
    o.d.style.opacity = (1 - k * k).toFixed(2);
    o.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${sc.toFixed(2)})`;
  }
}

// ============================================================ room builder
let _mirMat = null;
function MIRROR_MAT() {
  if (_mirMat) return _mirMat;
  const t = canvasTex(128, 160, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#e9f6ff'); gr.addColorStop(1, '#8fb6d9');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.65)';
    g.beginPath(); g.moveTo(w * 0.15, h); g.lineTo(w * 0.45, h); g.lineTo(w * 0.95, h * 0.2); g.lineTo(w * 0.75, h * 0.2); g.fill();
    g.strokeStyle = '#c9d3e0'; g.lineWidth = 8; g.strokeRect(0, 0, w, h);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return (_mirMat = new THREE.MeshBasicMaterial({ map: t }));
}
function layoutRoom(loc) {
  const sp = 1.7;
  const W = Math.max(9, loc.back * sp + 4.8);
  const D = loc.side * sp + 5;
  const T = [];
  let id = 0;
  for (let i = 0; i < loc.side; i++) {
    const z = -D / 2 + 2.0 + i * sp;
    T.push({ id: id++, x: -W / 2 + 0.55, z, rot: Math.PI / 2 });
    T.push({ id: id++, x: W / 2 - 0.55, z, rot: -Math.PI / 2 });
  }
  for (let j = 0; j < loc.back; j++) T.push({ id: id++, x: (j - (loc.back - 1) / 2) * sp, z: -D / 2 + 0.55, rot: 0 });
  for (const t of T) { t.kind = loc.kind; t.scale = 1; }
  return { W, D, toilets: T, door: { x: 0, z: D / 2 - 0.5 } };
}
function toiletFwd(t) { return [Math.sin(t.rot), Math.cos(t.rot)]; }
function aabbRot(cx, cz, rot, x0, x1, z0, z1) {
  const c = Math.cos(rot), s = Math.sin(rot);
  let a = Infinity, b = -Infinity, e = Infinity, f = -Infinity;
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
    const wx = cx + x * c + z * s, wz = cz - x * s + z * c;
    a = Math.min(a, wx); b = Math.max(b, wx); e = Math.min(e, wz); f = Math.max(f, wz);
  }
  return { x0: a, x1: b, z0: e, z1: f };
}
function buildRoom(loc, lay) {
  const grp = new THREE.Group();
  const col = [];
  const anim = [];
  const { W, D } = lay;
  const H = 3.2;
  const outdoor = !!loc.outdoor;
  // floor
  const fw = outdoor ? W + 40 : W, fd = outdoor ? D + 40 : D;
  const ft = outdoor ? grassTex(loc.floor[0], loc.floor[1], fw / 2, fd / 2) : checkerTex(loc.floor[0], loc.floor[1], fw, fd);
  const floor = mesh(new THREE.PlaneGeometry(fw, fd), new THREE.MeshStandardMaterial({ map: ft, roughness: outdoor ? 0.95 : loc.dark ? 0.12 : 0.28, metalness: 0 }), 0, 0, 0, grp);
  floor.rotation.x = -Math.PI / 2;
  const partM = M(loc.part, { r: 0.45 });
  if (!outdoor) {
    const wt = loc.kind === 'space' ? canvasTex(256, 256, (g, w) => { g.fillStyle = loc.wall; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(60,80,110,.35)'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, w - 12); g.fillStyle = 'rgba(60,80,110,.4)'; for (const [x, y] of [[20, 20], [w - 20, 20], [20, w - 20], [w - 20, w - 20]]) { g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); } }) : null;
    const wallSeg = (len, x, z, ry) => {
      const t = wt ? wt.clone() : tileTex(loc.wall, 8, len / 1.2, 2.1 / 1.2);
      if (wt) { t.needsUpdate = true; t.repeat.set(len / 2, 1); }
      const low = mesh(new THREE.PlaneGeometry(len, 2.1), new THREE.MeshStandardMaterial({ map: t, roughness: 0.3 }), x, 1.05, z, grp); low.rotation.y = ry;
      const up = mesh(new THREE.PlaneGeometry(len, H - 2.1), M(new THREE.Color(loc.wallB).getHex(), { r: 0.8, flat: false }), x, 2.1 + (H - 2.1) / 2, z, grp); up.rotation.y = ry;
      const trim = mesh(BOX(len, 0.08, 0.04), partM, x, 2.12, z, grp); trim.rotation.y = ry;
    };
    wallSeg(W, 0, -D / 2, 0);
    wallSeg(W, 0, D / 2, Math.PI);
    wallSeg(D, -W / 2, 0, Math.PI / 2);
    wallSeg(D, W / 2, 0, -Math.PI / 2);
    const ceil = mesh(new THREE.PlaneGeometry(W, D), M(new THREE.Color(loc.ceil).getHex(), { r: 0.9, flat: false, e: new THREE.Color(loc.ceil).multiplyScalar(0.45).getHex() }), 0, H, 0, grp);
    ceil.rotation.x = Math.PI / 2;
    // fluorescent fixtures
    for (let z = -D / 2 + 1.8; z < D / 2 - 0.8; z += 3) {
      for (const x of W > 10 ? [-W / 4, W / 4] : [0]) {
        mesh(BOX(0.3, 0.06, 1.5), M(0x9aa4b0, { r: 0.4, m: 0.5 }), x, H - 0.03, z, grp);
        const tube = mesh(BOX(0.2, 0.04, 1.4), BM(loc.dark ? 0xff2e88 : 0xf4fff9), x, H - 0.07, z, grp);
        if (Math.random() < 0.25) anim.push({ k: 'flicker', m: tube, base: tube.material.color.clone() });
      }
    }
    // door + exit sign
    mesh(BOX(1.3, 2.3, 0.08), M(0x2a2f3a), 0, 1.15, D / 2 - 0.03, grp);
    const door = mesh(BOX(1.1, 2.15, 0.05), partM, 0, 1.08, D / 2 - 0.09, grp);
    door.position.x = -0.05;
    const exit = textPlane('ВЫХОД', '#eafff0', 0.7, 0.18, '900 70px Unbounded, sans-serif');
    exit.position.set(0, 2.55, D / 2 - 0.06); exit.rotation.y = Math.PI; grp.add(exit);
    mesh(BOX(0.76, 0.22, 0.04), M(0x0f8a3c, { e: 0x0a5a28 }), 0, 2.55, D / 2 - 0.03, grp);
    // sinks + mirrors on the front wall
    for (let x = 1.5; x < W / 2 - 0.5; x += 1.25) for (const sx of [-1, 1]) {
      const X = sx * x, Z = D / 2 - 0.3;
      mesh(CYL(0.07, 0.09, 0.75, 8), M(loc.porc, { r: 0.15 }), X, 0.375, Z, grp);
      const basin = mesh(BOX(0.55, 0.14, 0.42), M(loc.porc, { r: 0.15, m: loc.kind === 'gold' ? 1 : 0 }), X, 0.82, Z - 0.05, grp);
      mesh(BOX(0.45, 0.02, 0.3), M(0x7fc6e8, { r: 0.1 }), X, 0.89, Z - 0.05, grp);
      mesh(CYL(0.02, 0.02, 0.18, 6), M(0xdde4ee, { r: 0.15, m: 1 }), X, 0.98, Z + 0.12, grp);
      const mir = mesh(new THREE.PlaneGeometry(0.6, 0.8), MIRROR_MAT(), X, 1.6, D / 2 - 0.02, grp);
      mir.rotation.y = Math.PI;
      col.push({ x0: X - 0.3, x1: X + 0.3, z0: Z - 0.3, z1: D / 2 });
      void basin;
    }
    // graffiti
    const gl = loc.graffiti || [];
    gl.forEach((txt, i) => {
      const colr = pick(['#d81e2c', '#1a1a1a', '#1f3fd1', '#7a1fa2']);
      const tp = textPlane(txt, colr, 1.8, 0.45, (i % 2 ? '700 54px Rubik, sans-serif' : '900 54px Unbounded, sans-serif'), rand(-0.12, 0.12));
      const where = i % 4, y = 2.45 + (i % 2) * 0.3;
      if (where === 0) tp.position.set(-W / 4, y, -D / 2 + 0.02);
      else if (where === 3) tp.position.set(W / 4, y, -D / 2 + 0.02);
      else if (where === 1) { tp.position.set(-W / 2 + 0.02, y, -D / 6 + i * 0.7); tp.rotation.y = Math.PI / 2; }
      else { tp.position.set(W / 2 - 0.02, y, D / 6 - i * 0.7); tp.rotation.y = -Math.PI / 2; }
      grp.add(tp);
    });
    // partitions between stalls
    if (loc.kind !== 'bio') {
      const zs = new Set();
      for (const t of lay.toilets) if (Math.abs(t.rot) > 0.1) { zs.add((t.z - 0.85).toFixed(2)); zs.add((t.z + 0.85).toFixed(2)); }
      for (const zz of zs) for (const sx of [-1, 1]) {
        const z = +zz, x = sx * (W / 2 - 0.62);
        mesh(BOX(1.24, 1.55, 0.05), partM, x, 0.95, z, grp);
        mesh(CYL(0.02, 0.02, 0.17, 5), M(0xdde4ee, { m: 1, r: 0.2 }), x - sx * 0.55, 0.085, z, grp);
        col.push({ x0: x - 0.62, x1: x + 0.62, z0: z - 0.05, z1: z + 0.05 });
      }
      const xs = new Set();
      for (const t of lay.toilets) if (Math.abs(t.rot) < 0.1) { xs.add((t.x - 0.85).toFixed(2)); xs.add((t.x + 0.85).toFixed(2)); }
      for (const xx of xs) {
        const x = +xx, z = -D / 2 + 0.62;
        mesh(BOX(0.05, 1.55, 1.24), partM, x, 0.95, z, grp);
        col.push({ x0: x - 0.05, x1: x + 0.05, z0: z - 0.62, z1: z + 0.62 });
      }
    }
  } else {
    // festival: fence, trees, stage, sky
    const fence = M(0x8a5a2b, { r: 0.8 });
    for (const [x0, z0, x1, z1] of [[-W / 2 - 0.3, -D / 2 - 0.3, W / 2 + 0.3, -D / 2 - 0.3], [-W / 2 - 0.3, D / 2 + 0.3, W / 2 + 0.3, D / 2 + 0.3], [-W / 2 - 0.3, -D / 2 - 0.3, -W / 2 - 0.3, D / 2 + 0.3], [W / 2 + 0.3, -D / 2 - 0.3, W / 2 + 0.3, D / 2 + 0.3]]) {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 1.2);
      for (let i = 0; i <= n; i++) mesh(BOX(0.1, 1.1, 0.1), fence, lerp(x0, x1, i / n), 0.55, lerp(z0, z1, i / n), grp);
      const rail = mesh(BOX(len, 0.08, 0.06), fence, (x0 + x1) / 2, 0.85, (z0 + z1) / 2, grp);
      rail.rotation.y = Math.atan2(-(z1 - z0), x1 - x0);
      const rail2 = rail.clone(); rail2.position.y = 0.45; grp.add(rail2);
    }
    for (let i = 0; i < 26; i++) {
      const a = rand(0, TAU), r = rand(Math.max(W, D) / 2 + 3, Math.max(W, D) / 2 + 16);
      const x = Math.cos(a) * r, z = Math.sin(a) * r, s = rand(0.8, 1.6);
      mesh(CYL(0.12 * s, 0.16 * s, 1.2 * s, 6), M(0x6b4423), x, 0.6 * s, z, grp);
      mesh(geo('tree', () => new THREE.ConeGeometry(1, 2.2, 7)), M(pick([0x2e8b3a, 0x3aa148, 0x247a30])), x, 1.2 * s + 1.0 * s, z, grp).scale.setScalar(s);
    }
    const stage = new THREE.Group(); stage.position.set(0, 0, -D / 2 - 9); grp.add(stage);
    mesh(BOX(12, 1.2, 5), M(0x1a1a22), 0, 0.6, 0, stage);
    mesh(BOX(12.4, 0.3, 0.3), M(0x333333, { m: 0.8 }), 0, 6, 2.3, stage);
    for (const x of [-6, 6]) mesh(BOX(0.3, 6, 0.3), M(0x333333, { m: 0.8 }), x, 3, 2.3, stage);
    const ban = textPlane('ПИВО-РОК 2026', '#ffc928', 9, 2.2, '900 72px Unbounded, sans-serif'); ban.position.set(0, 4.6, 2.35); stage.add(ban);
    mesh(BOX(9.4, 2.4, 0.1), M(0xff2e88), 0, 4.6, 2.28, stage);
    for (const x of [-4.5, 4.5]) { mesh(BOX(1.4, 2.6, 1.2), M(0x111111), x, 2.5, 1.5, stage); mesh(CYL(0.45, 0.45, 0.05, 12), M(0x333333), x, 2.8, 2.12, stage).rotation.x = Math.PI / 2; }
    // bio cabins
    for (const t of lay.toilets) {
      const cab = new THREE.Group(); cab.position.set(t.x, 0, t.z); cab.rotation.y = t.rot; grp.add(cab);
      const cm = M(loc.part, { r: 0.5 });
      mesh(BOX(1.3, 2.35, 0.05), cm, 0, 1.175, -0.5, cab);
      mesh(BOX(0.05, 2.35, 1.4), cm, -0.65, 1.175, 0.2, cab);
      mesh(BOX(0.05, 2.35, 1.4), cm, 0.65, 1.175, 0.2, cab);
      mesh(BOX(1.4, 0.1, 1.5), M(0xf4f8ff, { r: 0.6 }), 0, 2.4, 0.2, cab);
      const dr = new THREE.Group(); dr.position.set(0.65, 0, 0.9); dr.rotation.y = -1.9; cab.add(dr);
      mesh(BOX(1.25, 2.2, 0.05), cm, -0.62, 1.12, 0, dr);
      mesh(BOX(0.18, 0.06, 0.02), M(0xd81e2c), -1.05, 1.2, 0.03, dr);
      for (const sx of [-0.65, 0.65]) col.push(aabbRot(t.x, t.z, t.rot, sx - 0.05, sx + 0.05, -0.5, 0.9));
      col.push(aabbRot(t.x, t.z, t.rot, -0.65, 0.65, -0.55, -0.45));
    }
  }
  // location flavour
  if (loc.id === 'club') {
    const ball = mesh(ICO(0.45, 1), M(0xe8eef5, { m: 1, r: 0.05 }), 0, H - 0.8, 0, grp);
    anim.push({ k: 'spin', m: ball, s: 0.6 });
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(i % 2 ? 0xff2e88 : 0x2fd3ff, 6, 14, 1.2);
      pl.position.set((i % 2 ? -1 : 1) * W / 4, 2.4, (i < 2 ? -1 : 1) * D / 4);
      grp.add(pl); anim.push({ k: 'disco', l: pl, ph: i * 1.6 });
    }
    for (const sx of [-1, 1]) { mesh(BOX(0.04, 0.06, D - 0.4), BM(sx < 0 ? 0xff2e88 : 0x2fd3ff), sx * (W / 2 - 0.03), 2.6, 0, grp); }
    mesh(BOX(W - 0.4, 0.06, 0.04), BM(0xffc928), 0, 2.6, -D / 2 + 0.03, grp);
  }
  if (loc.id === 'space') {
    const win = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#05081a'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${Math.random()})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      const gr = g.createRadialGradient(w * 0.7, h * 1.6, h * 0.9, w * 0.7, h * 1.6, h * 1.25); gr.addColorStop(0, '#2f7bff'); gr.addColorStop(0.85, '#7fd3ff'); gr.addColorStop(1, 'rgba(127,211,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(w * 0.7, h * 1.6, h * 1.25, 0, TAU); g.fill();
    });
    win.wrapS = win.wrapT = THREE.ClampToEdgeWrapping;
    for (const sx of [-1, 1]) { const wm = mesh(new THREE.PlaneGeometry(2.6, 1.0), new THREE.MeshBasicMaterial({ map: win }), sx * 2.2, 2.65, -D / 2 + 0.03, grp); void wm; mesh(BOX(2.75, 1.15, 0.03), M(0x5a6a85, { m: 0.7, r: 0.3 }), sx * 2.2, 2.65, -D / 2 + 0.01, grp); }
    for (const x of [-W / 2 + 0.3, W / 2 - 0.3]) mesh(CYL(0.08, 0.08, D, 6), M(0xff6a00, { r: 0.4 }), x, H - 0.25, 0, grp).rotation.x = Math.PI / 2;
  }
  if (loc.id === 'palace') {
    const carpet = mesh(new THREE.PlaneGeometry(2.2, D - 0.6), M(0xb0122f, { r: 0.95, flat: false }), 0, 0.006, 0, grp); carpet.rotation.x = -Math.PI / 2;
    const ch = new THREE.Group(); ch.position.set(0, H - 0.9, 0); grp.add(ch);
    const ring = mesh(geo('chand', () => new THREE.TorusGeometry(0.7, 0.04, 6, 20)), M(0xffc928, { m: 1, r: 0.2 }), 0, 0, 0, ch); ring.rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; mesh(ICO(0.07, 0), BM(0xfff4c9), Math.cos(a) * 0.7, -0.12, Math.sin(a) * 0.7, ch); }
    mesh(CYL(0.02, 0.02, 0.9, 5), M(0xffc928, { m: 1, r: 0.2 }), 0, 0.45, 0, ch);
    anim.push({ k: 'spin', m: ch, s: 0.15 });
    const frames = [[0x2a4d8f, 'Вован Вованыч'], [0x8f2a4d, 'Яхта №3']];
    frames.forEach(([c, txt], i) => {
      const x = (i ? 1 : -1) * 2.4;
      mesh(BOX(1.5, 1.1, 0.06), M(0xffc928, { m: 1, r: 0.25 }), x, 2.55, D / 2 - 0.05, grp);
      mesh(BOX(1.3, 0.9, 0.02), M(c), x, 2.55, D / 2 - 0.09, grp);
      const tp = textPlane(txt, '#ffe9a8', 1.2, 0.3, '700 54px Rubik, sans-serif'); tp.position.set(x, 2.55, D / 2 - 0.11); tp.rotation.y = Math.PI; grp.add(tp);
    });
  }
  // toilets as colliders
  for (const t of lay.toilets) col.push(aabbRot(t.x, t.z, t.rot, -0.3, 0.3, -0.5, 0.38));
  return { grp, col, anim, W, D };
}
function animateRoom(room, t) {
  for (const a of room.anim) {
    if (a.k === 'flicker') { const on = Math.sin(t * 23) + Math.sin(t * 7.3) > -1.4 || Math.random() > 0.3; a.m.material.color.copy(a.base).multiplyScalar(on ? 1 : 0.35); }
    else if (a.k === 'spin') a.m.rotation.y = t * a.s;
    else if (a.k === 'disco') { a.l.intensity = 4 + Math.sin(t * 3 + a.ph) * 3; a.l.position.y = 2.2 + Math.sin(t * 2 + a.ph) * 0.4; }
  }
}
