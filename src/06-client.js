
// ============================================================ client state
const G = {
  mode: 'menu', myId: 'H', loc: 0, room: null, lay: null,
  toilets: new Map(), npcs: new Map(), others: new Map(), rolls: [],
  event: null, flood: 0, floodMesh: null, combo: 0, comboT: 0, adren: 0, stink: 0,
  third: false, locked: false, freeLook: false, chatOpen: false, pauseOpen: false, cerOpen: false,
  time: 0, lastHost: 0, hitQ: [], hitT: 0, stT: 0, earn: [], aim: null, marks: new Map(),
};
const me = {
  pos: new THREE.Vector3(0, 0, 3), vel: new THREE.Vector3(), kb: new THREE.Vector3(), yaw: 0, pitch: -0.1,
  ground: true, bob: 0, stepT: 0, strokeT: 0, pokeCD: 0, throwCD: 0, scrub: false, stab: 0, shake: 0, wave: 0, av: null,
};
const keys = {};
const myBots = [];
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _dir = new THREE.Vector3(), _head = new THREE.Vector3();

// ---------- first-person viewmodel (rendered in its own pass so it never clips)
const vmScene = new THREE.Scene();
vmScene.environment = scene.environment;
vmScene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.1));
const vmSun = new THREE.DirectionalLight(0xffffff, 1.6); vmSun.position.set(2, 4, 3); vmScene.add(vmSun);
const vmCam = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.01, 10);
window.addEventListener('resize', () => { vmCam.aspect = innerWidth / innerHeight; vmCam.updateProjectionMatrix(); });
const vmRig = new THREE.Group(); vmScene.add(vmRig);
let vmFork = null, vmForkIdx = -1;
const vmHand = new THREE.Group(); vmRig.add(vmHand);
mesh(SPH(0.032, 9, 7), M(0xffd21f, { r: 0.35 }), 0, -0.01, 0.04, vmHand).scale.set(1, 0.9, 1.35);
mesh(CYL(0.03, 0.036, 0.07, 8), M(0xffd21f, { r: 0.35 }), 0, -0.016, 0.1, vmHand).rotation.x = Math.PI / 2;
function setViewFork(idx) {
  if (vmForkIdx === idx) return;
  vmForkIdx = idx;
  if (vmFork) vmRig.remove(vmFork);
  vmFork = buildFork(idx);
  vmRig.add(vmFork);
}

// ============================================================ world (client view)
function disposeGroup(g) {
  g.traverse((o) => {
    if (o.isMesh) {
      const m = o.material;
      if (m && !MATS_SET.has(m)) { if (m.map) m.map.dispose(); m.dispose(); }
      if (o.geometry && !GEO_SET.has(o.geometry)) o.geometry.dispose();
    }
  });
}
const MATS_SET = { has: (m) => [...MATS.values()].includes(m) };
const GEO_SET = { has: (g) => Object.values(GEO).includes(g) };

function loadWorld(snap) {
  if (G.room) { scene.remove(G.room.grp); disposeGroup(G.room.grp); }
  for (const tv of G.toilets.values()) scene.remove(tv.g);
  G.toilets.clear();
  for (const n of G.npcs.values()) { scene.remove(n.av.g); removeLabel(n.label); }
  G.npcs.clear();
  for (const r of G.rolls) scene.remove(r.g);
  G.rolls.length = 0;
  for (const m of G.marks.values()) m.remove();
  G.marks.clear();
  G.loc = snap.loc;
  const L = LOCS[snap.loc];
  G.lay = layoutRoom(L);
  G.room = buildRoom(L, G.lay);
  scene.add(G.room.grp);
  scene.background = new THREE.Color(L.outdoor ? 0x8fd3ff : L.fog);
  scene.fog = new THREE.Fog(L.outdoor ? 0x9fdcff : L.fog, L.outdoor ? 25 : 11, L.outdoor ? 75 : 34);
  hemi.intensity = L.dark ? 0.35 : 0.9;
  hemi.color.set(L.dark ? 0x8a6cff : 0xffffff);
  sun.intensity = L.dark ? 0.35 : L.outdoor ? 1.9 : 1.2;
  AU.setHum(!L.outdoor);
  for (const T of snap.T) addToilet(T.d, T.st);
  G.event = null; G.flood = 0;
  if (snap.ev) setEvent(snap.ev.k, snap.ev.d, true);
  me.pos.set(rand(-0.6, 0.6), 0, G.lay.D / 2 - 1.6);
  me.vel.set(0, 0, 0); me.kb.set(0, 0, 0);
  me.yaw = 0; me.pitch = -0.12;
  for (const b of myBots) { b.x = rand(-1, 1); b.z = G.lay.D / 2 - 1; b.tid = null; b.path = []; }
  if (G.floodMesh) { scene.remove(G.floodMesh); G.floodMesh = null; }
  G.floodMesh = mesh(new THREE.PlaneGeometry(G.lay.W, G.lay.D), M(0x6b4a1c, { r: 0.1, t: 0.75, flat: false }), 0, -1, 0);
  G.floodMesh.rotation.x = -Math.PI / 2;
  scene.add(G.floodMesh);
  updateHud(true);
}
function addToilet(d, st) {
  if (G.toilets.has(d.id)) removeToilet(d.id);
  const L = LOCS[G.loc];
  const g = buildToilet(d.kind, L, d.scale || 1);
  g.position.set(d.x, 0, d.z);
  g.rotation.y = d.rot;
  scene.add(g);
  g.updateMatrixWorld(true);
  const tv = { id: d.id, d, g, stains: new Map(), boss: !!d.boss, puffT: rand(0, 2), col: null, rise: d.boss ? 0 : 1 };
  if (d.boss) { tv.col = aabbRot(d.x, d.z, d.rot, -0.75, 0.75, -1.2, 0.9); g.position.y = -2.2; }
  G.toilets.set(d.id, tv);
  setStains(tv, st || []);
  return tv;
}
function removeToilet(id) {
  const tv = G.toilets.get(id);
  if (!tv) return;
  scene.remove(tv.g);
  G.toilets.delete(id);
  const mk = G.marks.get(id); if (mk) { mk.remove(); G.marks.delete(id); }
}
function setStains(tv, list) {
  const keep = new Set(list.map((s) => s.id));
  for (const [sid, sv] of tv.stains) if (!keep.has(sid)) { tv.g.remove(sv.m); tv.stains.delete(sid); }
  for (const s of list) {
    let sv = tv.stains.get(s.id);
    if (!sv) {
      const m = buildStain(s);
      tv.g.add(m);
      tv.g.updateMatrixWorld(true);
      const wp = new THREE.Vector3();
      m.getWorldPosition(wp);
      if (tv.boss) wp.y += 2.2 * (1 - tv.rise);
      sv = { sid: s.id, k: s.k, hp: s.hp, mhp: s.mhp, s: s.s, m, wp, r: Math.max(0.07, s.s * (tv.d.scale || 1) * 1.45), grow: 0, hitT: 0, myT: -9, dead: false };
      m.scale.setScalar(0.0001);
      tv.stains.set(s.id, sv);
    } else if (G.time - sv.myT > 0.5) sv.hp = s.hp;
  }
}
function killStain(tv, sv, fx) {
  tv.g.remove(sv.m);
  tv.stains.delete(sv.sid);
  if (fx) { burst(sv.wp, STAIN[sv.k].col, 10, 1.8, 0.035); }
}
function onTh(u) {
  for (const [tid, sid, hp] of u) {
    const tv = G.toilets.get(tid);
    const sv = tv && tv.stains.get(sid);
    if (!sv) continue;
    if (hp <= 0) { if (!sv.dead) { killStain(tv, sv, true); AU.squish(sv.wp); } else killStain(tv, sv, false); continue; }
    if (sv.dead) { if (G.time - sv.deadT > 0.8) { sv.dead = false; sv.m.visible = true; sv.hp = hp; } continue; }
    if (hp < sv.hp - 1e-6 && G.time - sv.myT > 0.3) { sv.hitT = 0.15; burst(sv.wp, STAIN[sv.k].col, 3, 1.2, 0.025, 0.4); }
    if (G.time - sv.myT > 0.5) sv.hp = hp; else sv.hp = Math.min(sv.hp, hp);
  }
}
function aliveStains(tv) { let n = 0; for (const sv of tv.stains.values()) if (!sv.dead) n++; return n; }

// ============================================================ rewards & progression
function addXp(x) {
  S.xp += x;
  let ups = 0;
  while (S.xp >= xpNeed(S.level)) {
    S.xp -= xpNeed(S.level);
    S.level++; S.perkPending++; ups++;
    const nl = LOCS.find((l) => l.lvl === S.level);
    if (nl) feed('Открыта локация: ' + nl.name, 'gold');
  }
  if (ups) {
    AU.levelup();
    banner('УРОВЕНЬ ' + S.level, titleFor(S.level) + ' · выбери перк клавишами 1–3', 'gold');
    NET.sendToHost({ t: 'ann', k: 'lvl', v: S.level });
  }
}
function onCleaned(m) {
  const tv = G.toilets.get(m.tid);
  if (!tv) return;
  for (const sv of tv.stains.values()) tv.g.remove(sv.m);
  tv.stains.clear();
  const sc = tv.d.scale || 1;
  const pos = new THREE.Vector3(tv.d.x, 0.55 * sc, tv.d.z);
  sparkle(pos, m.boss ? 90 : 24);
  tv.shine = 1;
  const share = m.c[G.myId];
  if (share === undefined) { AU.flush(pos, 0.5); return; }
  const st = stats();
  G.combo = G.comboT > 0 ? G.combo + 1 : 1;
  G.comboT = st.comboWin;
  const comboMult = 1 + Math.min(G.combo - 1, 30) * 0.1;
  const evMult = m.ev === 'rush' ? 1.5 : m.ev === 'shawarma' ? 2 : 1;
  const team = 1 + 0.1 * PL('team') * G.others.size;
  const sf = 0.35 + 0.65 * share;
  const n = Math.max(1, m.n);
  let coins = coinPerStain(m.tier) * n * st.coinMult * comboMult * evMult * team * sf;
  coins += m.g * coinPerStain(m.tier) * 25 * st.coinMult * sf;
  let xp = xpPerStain(m.tier) * n * st.xpMult * sf * (1 + Math.min(G.combo - 1, 30) * 0.03);
  let cnt = 1;
  if (m.boss) { coins *= 8; xp *= 6; cnt = 25; S.st.boss++; banner('ЗАСОР ПОБЕЖДЁН!', '+25 унитазов в зачёт', 'gold'); }
  if (m.g) { S.st.gold++; banner('ЗОЛОТАЯ КАКАШКА!', '+' + fmt(m.g * coinPerStain(m.tier) * 25 * st.coinMult * sf) + ' монет', 'gold'); }
  const before = S.toilets;
  S.coins += coins; S.total += coins; S.toilets += cnt;
  if (G.others.size) S.st.coop += cnt;
  S.st.maxCombo = Math.max(S.st.maxCombo, G.combo);
  G.earn.push([G.time, coins]);
  addXp(xp);
  popup('+' + fmt(coins), pos.clone().setY(pos.y + 0.5), m.boss || m.g ? 'big' : '');
  popup('+' + fmt(xp) + ' XP', pos.clone().setY(pos.y + 0.15), 'xp', 0.9);
  AU.clean(G.combo, pos); AU.coin();
  if (PL('adren')) G.adren = 3;
  if (PL('reson')) resonance(tv);
  if (Math.floor(before / 1000) !== Math.floor(S.toilets / 1000)) NET.sendToHost({ t: 'ann', k: 'mile', v: Math.floor(S.toilets / 1000) * 1000 });
  if (Math.floor(before / 100) !== Math.floor(S.toilets / 100) && S.toilets < 1000) feed(fmt(Math.floor(S.toilets / 100) * 100) + ' унитазов! Осталось ' + fmt(GOLD_GOAL - S.toilets) + ' до золотой вилки', 'gold');
  checkGolden();
  checkAch();
  saveDirty = true;
}
function resonance(src) {
  let best = null, bd = 1e9;
  for (const tv of G.toilets.values()) {
    if (tv === src || !aliveStains(tv)) continue;
    const d = Math.hypot(tv.d.x - src.d.x, tv.d.z - src.d.z);
    if (d < bd) { bd = d; best = tv; }
  }
  if (!best) return;
  let tot = 0;
  for (const sv of best.stains.values()) if (!sv.dead) tot += sv.hp;
  let dmg = tot * 0.15 * PL('reson');
  for (const sv of best.stains.values()) { if (sv.dead || dmg <= 0) continue; const d = Math.min(dmg, sv.hp); applyHit(best, sv, d, true); dmg -= d; }
  sparkle(new THREE.Vector3(best.d.x, 0.6, best.d.z), 10, 0x9be7ff);
}
function checkGolden() {
  if (S.toilets >= GOLD_GOAL && !S.forks.includes(GOLD_IDX)) {
    S.forks.push(GOLD_IDX);
    S.fork = GOLD_IDX;
    save();
    ceremony();
    NET.sendToHost({ t: 'ann', k: 'gold', v: S.toilets });
  }
}
function checkAch() {
  for (const a of ACH) {
    if (S.ach[a.id] || !a.ok(S)) continue;
    S.ach[a.id] = 1;
    S.coins += a.coins; S.total += a.coins;
    feed('Достижение: ' + a.name + (a.coins ? ' · +' + fmt(a.coins) + ' монет' : ''), 'gold');
    AU.notify();
  }
  S.hatSeen = S.hatSeen || ['none'];
  for (const h of HATS) if (!S.hatSeen.includes(h.id) && h.ok(S)) { S.hatSeen.push(h.id); feed('Новая шапка в гардеробе: ' + h.name, 'pink'); }
}

// ============================================================ scrubbing
function aimStain() {
  const st = stats();
  camera.getWorldPosition(_v2);
  camera.getWorldDirection(_dir);
  _head.set(me.pos.x, me.pos.y + 1.62, me.pos.z);
  const reach = st.reach;
  let best = null, bestT = Infinity;
  for (const tv of G.toilets.values()) {
    if (!tv.stains.size) continue;
    const sc = tv.d.scale || 1;
    if (Math.hypot(tv.d.x - me.pos.x, tv.d.z - me.pos.z) > reach + 1.4 * sc) continue;
    for (const sv of tv.stains.values()) {
      if (sv.dead) continue;
      _v.subVectors(sv.wp, _v2);
      const t = _v.dot(_dir);
      if (t < 0) continue;
      const d2 = _v.lengthSq() - t * t, r = sv.r * 1.5;
      if (d2 > r * r) continue;
      if (_head.distanceTo(sv.wp) > reach) continue;
      if (t < bestT) { bestT = t; best = [tv, sv]; }
    }
  }
  return best;
}
function aimToilet() {
  camera.getWorldDirection(_dir);
  _head.set(me.pos.x, me.pos.y + 1.62, me.pos.z);
  for (const tv of G.toilets.values()) {
    _v.set(tv.d.x, 0.5 * (tv.d.scale || 1), tv.d.z).sub(_head);
    const d = _v.length();
    if (d < 2.3 * (tv.d.scale || 1) && _v.normalize().dot(_dir) > 0.88) return tv;
  }
  return null;
}
function applyHit(tv, sv, dmg, quiet) {
  dmg = Math.min(dmg, sv.hp);
  if (!(dmg > 0)) return;
  sv.hp -= dmg;
  sv.hitT = 0.15; sv.myT = G.time;
  if (sv.hp <= sv.mhp * 1e-3) dmg += sv.mhp * 0.01;
  G.hitQ.push([tv.id, sv.sid, dmg]);
  if (sv.hp <= sv.mhp * 1e-3) {
    sv.dead = true; sv.deadT = G.time; sv.m.visible = false;
    burst(sv.wp, STAIN[sv.k].col, quiet ? 6 : 14, 2, 0.04);
    if (!quiet) { AU.squish(sv.wp); AU.pop(sv.wp); }
    S.st.stains++;
  }
}
function stroke() {
  const st = stats();
  me.stab = 1;
  me.lastStroke = G.time;
  const hit = aimStain();
  G.aim = hit;
  if (!hit) {
    const tv = aimToilet();
    if (tv) { AU.tink(); camera.getWorldDirection(_dir); _v.copy(camera.position).addScaledVector(_dir, 1.2); burst(_v, 0xffffff, 2, 0.8, 0.015, 0.3); }
    else AU.whoosh();
    return;
  }
  const [tv, sv] = hit;
  const stinkF = 1 - 0.35 * G.stink;
  let dmg = st.power * stinkF;
  const crit = Math.random() < st.crit;
  if (crit) dmg *= st.critMult;
  if (Math.random() < st.double) dmg *= 2;
  const wp = sv.wp.clone();
  applyHit(tv, sv, dmg);
  const splashAll = crit && PL('splash');
  if (st.splash > 0 || splashAll) {
    const rad = (splashAll ? 0.6 : 0.28) * (tv.d.scale || 1);
    for (const o of tv.stains.values()) if (o !== sv && !o.dead && o.wp.distanceTo(wp) < rad) applyHit(tv, o, dmg * (splashAll ? 1 : st.splash), true);
  }
  burst(wp, STAIN[sv.k].col, crit ? 9 : 4, 1.6, 0.025, 0.5, 1);
  AU.scrape(FORKS[S.fork].metal, null);
  if (crit) { AU.crit(); popup('КРИТ ×3', wp.clone().setY(wp.y + 0.2), 'crit', 0.7); me.shake = Math.max(me.shake, 0.12); }
}
function poke() {
  if (me.pokeCD > 0) return;
  me.pokeCD = 0.45; me.stab = 1.8;
  AU.whoosh();
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  let best = null, bd = 2.2;
  const test = (x, z, kind, id) => {
    const dx = x - me.pos.x, dz = z - me.pos.z, d = Math.hypot(dx, dz);
    if (d < bd && d > 0.01 && (dx * fx + dz * fz) / d > 0.6) { bd = d; best = { kind, id, x, z }; }
  };
  for (const [id, o] of G.others) test(o.pos.x, o.pos.z, 'p', id);
  for (const [id, n] of G.npcs) test(n.av.g.position.x, n.av.g.position.z, 'n', id);
  if (!best) return;
  _v.set(best.x, 1.1, best.z);
  AU.bonk(_v);
  burst(_v, 0xffffff, 6, 1.5, 0.03, 0.4);
  if (best.kind === 'p') NET.sendToHost({ t: 'push', tgt: best.id, v: [fx * 7, 3.5, fz * 7] });
  else { NET.sendToHost({ t: 'npoke', nid: best.id, v: [fx * 6, fz * 6] }); S.st.pokes++; checkAch(); }
}
function throwRoll() {
  if (me.throwCD > 0) return;
  me.throwCD = 0.55;
  camera.getWorldDirection(_dir);
  const p = new THREE.Vector3(me.pos.x, me.pos.y + 1.45, me.pos.z).addScaledVector(_dir, 0.45);
  const v = _dir.clone().multiplyScalar(13).add(new THREE.Vector3(me.vel.x * 0.5, 2.2, me.vel.z * 0.5));
  spawnRoll(p, v, G.myId);
  NET.sendToHost({ t: 'tp', p: [p.x, p.y, p.z].map((x) => +x.toFixed(2)), v: [v.x, v.y, v.z].map((x) => +x.toFixed(2)) });
  AU.throwS();
  me.stab = 1.2;
}
function spawnRoll(p, v, owner) {
  const g = buildRoll();
  scene.add(g);
  G.rolls.push({ g, p: p.clone(), v: v.clone(), owner, life: 4, spin: rand(9, 15), hit: false });
  if (G.rolls.length > 30) { const r = G.rolls.shift(); scene.remove(r.g); }
}
function updRolls(dt) {
  const W = G.lay.W, D = G.lay.D;
  for (let i = G.rolls.length - 1; i >= 0; i--) {
    const r = G.rolls[i];
    r.life -= dt;
    if (r.life <= 0) { scene.remove(r.g); G.rolls.splice(i, 1); continue; }
    r.v.y -= 14 * dt;
    r.p.addScaledVector(r.v, dt);
    if (r.p.y < 0.06) { r.p.y = 0.06; r.v.y *= -0.4; r.v.x *= 0.75; r.v.z *= 0.75; r.spin *= 0.7; }
    if (Math.abs(r.p.x) > W / 2 - 0.06) { r.p.x = Math.sign(r.p.x) * (W / 2 - 0.06); r.v.x *= -0.5; }
    if (Math.abs(r.p.z) > D / 2 - 0.06) { r.p.z = Math.sign(r.p.z) * (D / 2 - 0.06); r.v.z *= -0.5; }
    if (r.p.y < 1.9) for (const c of colliders()) {
      if (r.p.x > c.x0 && r.p.x < c.x1 && r.p.z > c.z0 && r.p.z < c.z1) { r.p.addScaledVector(r.v, -dt); r.v.x *= -0.45; r.v.z *= -0.45; break; }
    }
    r.g.position.copy(r.p);
    r.g.rotation.x += r.spin * dt; r.g.rotation.z += r.spin * 0.6 * dt;
    if (r.owner !== G.myId || r.hit) continue;
    const pw = 1 + 0.5 * PL('throw');
    for (const [id, o] of G.others) {
      if (Math.hypot(r.p.x - o.pos.x, r.p.z - o.pos.z) < 0.5 && r.p.y > o.pos.y + 0.1 && r.p.y < o.pos.y + 1.9) {
        r.hit = true;
        NET.sendToHost({ t: 'push', tgt: id, v: [r.v.x * 0.45 * pw, 3, r.v.z * 0.45 * pw] });
        S.st.tp++; AU.bonk(r.p); popup('ПОПАЛ!', r.p.clone().setY(r.p.y + 0.3), 'crit', 0.8);
        r.v.multiplyScalar(-0.25); checkAch(); break;
      }
    }
    if (r.hit) continue;
    for (const [id, n] of G.npcs) {
      const np = n.av.g.position;
      if (Math.hypot(r.p.x - np.x, r.p.z - np.z) < 0.5 && r.p.y < 1.9) {
        r.hit = true;
        NET.sendToHost({ t: 'npoke', nid: id, v: [r.v.x * 0.4 * pw, r.v.z * 0.4 * pw] });
        S.st.tp++; S.st.pokes++; AU.bonk(r.p);
        r.v.multiplyScalar(-0.25); checkAch(); break;
      }
    }
    if (r.hit || !PL('throw')) continue;
    for (const tv of G.toilets.values()) for (const sv of tv.stains.values()) {
      if (!sv.dead && sv.wp.distanceTo(r.p) < 0.3 * (tv.d.scale || 1)) { applyHit(tv, sv, stats().power * 4 * PL('throw')); r.hit = true; break; }
    }
  }
}

// ============================================================ movement & collisions
function colliders() {
  const c = G.room ? G.room.col : [];
  const b = G.toilets.get(BOSS_ID);
  return b && b.col ? c.concat([b.col]) : c;
}
function collide(p, r) {
  const W = G.lay.W, D = G.lay.D;
  p.x = clamp(p.x, -W / 2 + r, W / 2 - r);
  p.z = clamp(p.z, -D / 2 + r, D / 2 - r);
  for (const c of colliders()) {
    const cx = clamp(p.x, c.x0, c.x1), cz = clamp(p.z, c.z0, c.z1);
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-9) { const d = Math.sqrt(d2); p.x += (dx / d) * (r - d); p.z += (dz / d) * (r - d); }
    else {
      const l = p.x - c.x0, rr = c.x1 - p.x, t = p.z - c.z0, bb = c.z1 - p.z, m = Math.min(l, rr, t, bb);
      if (m === l) p.x = c.x0 - r; else if (m === rr) p.x = c.x1 + r; else if (m === t) p.z = c.z0 - r; else p.z = c.z1 + r;
    }
  }
}
function onPuddle() {
  for (const tv of G.toilets.values()) {
    if (Math.abs(tv.d.x - me.pos.x) > 1.5 || Math.abs(tv.d.z - me.pos.z) > 1.5) continue;
    for (const sv of tv.stains.values()) if (!sv.dead && sv.k === 'pee' && sv.wp.y < 0.05 && Math.hypot(sv.wp.x - me.pos.x, sv.wp.z - me.pos.z) < sv.s * 1.4 + 0.15) return true;
  }
  return false;
}
function movePlayer(dt) {
  const st = stats();
  const can = G.mode === 'play' && !G.chatOpen && !G.pauseOpen && !G.cerOpen;
  let ix = 0, iz = 0;
  if (can) {
    ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (G.freeLook) me.yaw += ((keys.KeyE ? -1 : 0) + (keys.KeyQ ? 1 : 0)) * 2.4 * dt;
  }
  const il = Math.hypot(ix, iz) || 1; ix /= il; iz /= il;
  const s = Math.sin(me.yaw), c = Math.cos(me.yaw);
  const wx = ix * c + iz * s, wz = -ix * s + iz * c;
  const speed = st.speed * (keys.ShiftLeft || keys.ShiftRight ? 1.3 : 1) * (G.adren > 0 ? 1 + 0.15 * PL('adren') : 1);
  const slip = !PL('slip') && (G.flood > 0 || onPuddle());
  const acc = slip ? 1.4 : 14;
  me.vel.x += (wx * speed - me.vel.x) * Math.min(1, acc * dt);
  me.vel.z += (wz * speed - me.vel.z) * Math.min(1, acc * dt);
  if (!me.ground) me.vel.y -= 22 * dt;
  const kf = Math.pow(slip ? 0.5 : 0.04, dt);
  me.kb.x *= kf; me.kb.z *= kf;
  me.pos.x += (me.vel.x + me.kb.x) * dt;
  me.pos.z += (me.vel.z + me.kb.z) * dt;
  me.pos.y += me.vel.y * dt;
  if (me.pos.y <= 0) { if (!me.ground && me.vel.y < -3) AU.step(null); me.pos.y = 0; me.vel.y = 0; me.ground = true; }
  collide(me.pos, 0.33);
  for (const o of G.others.values()) {
    const dx = me.pos.x - o.pos.x, dz = me.pos.z - o.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.6 && d > 0.001) { me.pos.x += (dx / d) * (0.6 - d) * 0.5; me.pos.z += (dz / d) * (0.6 - d) * 0.5; }
  }
  const hs = Math.hypot(me.vel.x, me.vel.z);
  if (me.ground && hs > 0.5) {
    me.bob += dt * hs * 2.2;
    me.stepT -= dt * hs;
    if (me.stepT <= 0) { me.stepT = 1.6; AU.step(null); }
  }
}
function updateCamera(dt) {
  const hs = Math.hypot(me.vel.x, me.vel.z);
  const bob = me.ground ? Math.sin(me.bob * 2) * 0.035 * Math.min(1, hs / 4) : 0;
  me.shake = Math.max(0, me.shake - dt);
  const sh = me.shake * 0.12;
  const wob = G.stink * 0.05 * Math.sin(G.time * 1.7);
  camera.rotation.set(me.pitch + rand(-sh, sh), me.yaw + rand(-sh, sh), wob);
  if (!G.third) camera.position.set(me.pos.x, me.pos.y + 1.62 + bob, me.pos.z);
  else {
    const back = 3.1, side = 0.55;
    camera.position.set(me.pos.x + Math.sin(me.yaw) * back * Math.cos(me.pitch) + Math.cos(me.yaw) * side, me.pos.y + 1.95 - Math.sin(me.pitch) * back, me.pos.z + Math.cos(me.yaw) * back * Math.cos(me.pitch) - Math.sin(me.yaw) * side);
    const W = G.lay.W, D = G.lay.D;
    camera.position.x = clamp(camera.position.x, -W / 2 + 0.15, W / 2 - 0.15);
    camera.position.z = clamp(camera.position.z, -D / 2 + 0.15, D / 2 - 0.15);
    camera.position.y = clamp(camera.position.y, 0.3, LOCS[G.loc].outdoor ? 9 : 3.0);
  }
  camera.updateMatrixWorld();
}
function updateViewmodel(dt) {
  setViewFork(S.fork);
  const st = stats();
  me.stab = Math.max(0, me.stab - dt * Math.max(6, st.rate * 1.6));
  const k = Math.min(1, me.stab);
  const big = me.stab > 1 ? me.stab - 1 : 0;
  const hs = Math.hypot(me.vel.x, me.vel.z);
  const sway = Math.sin(me.bob) * 0.012 * Math.min(1, hs / 4);
  vmRig.scale.setScalar(0.6);
  vmRig.position.set(0.19 - k * 0.06 + sway, -0.2 + k * 0.05 + Math.abs(sway), -0.44 - k * 0.13 - big * 0.18);
  vmRig.rotation.set(0.38 - k * 0.32, 0.2 - k * 0.12, me.wave > 0 ? G.time * 14 : -0.12 + k * 0.2);
  if (vmFork && FORKS[S.fork].golden) vmFork.children.forEach((c) => { if (c.material && c.material.emissive) c.material.emissiveIntensity = 1 + Math.sin(G.time * 4) * 0.6; });
}

// ============================================================ fork-bots (owned by this client)
function syncBots() {
  const n = stats().bots;
  while (myBots.length < n) {
    const g = buildBot(S.color);
    scene.add(g);
    myBots.push({ g, x: rand(-1, 1), z: G.lay ? G.lay.D / 2 - 1 : 0, ry: Math.PI, tid: null, path: [], scrT: 0, idle: 0 });
  }
  while (myBots.length > n) scene.remove(myBots.pop().g);
}
function updBots(dt) {
  syncBots();
  if (!myBots.length) return;
  const st = stats();
  const claim = new Map();
  for (const b of myBots) if (b.tid != null) claim.set(b.tid, (claim.get(b.tid) || 0) + 1);
  for (const b of myBots) {
    let tv = b.tid != null ? G.toilets.get(b.tid) : null;
    if (tv && !aliveStains(tv)) { claim.set(b.tid, (claim.get(b.tid) || 1) - 1); tv = null; b.tid = null; }
    if (!tv) {
      b.idle -= dt;
      if (b.idle <= 0) {
        b.idle = 0.4;
        let best = null, bs = 1e9;
        for (const t of G.toilets.values()) {
          if (!aliveStains(t)) continue;
          const sc = Math.hypot(t.d.x - b.x, t.d.z - b.z) + (claim.get(t.id) || 0) * 4 + (t.boss ? -3 : 0);
          if (sc < bs) { bs = sc; best = t; }
        }
        if (best) {
          tv = best; b.tid = best.id; claim.set(best.id, (claim.get(best.id) || 0) + 1);
          const d = best.d, fx = Math.sin(d.rot), fz = Math.cos(d.rot), sc = d.scale || 1;
          const side = Math.abs(d.rot) > 0.1;
          const off = (claim.get(best.id) - 1) * 0.35;
          b.path = [side ? [d.x + fx * 2.1, d.z] : [d.x, d.z + 2.1], [d.x + fx * 0.62 * sc + (side ? 0 : off), d.z + fz * 0.62 * sc + (side ? off : 0)]];
          if (best.boss) b.path = [[d.x + rand(-1.2, 1.2), d.z + 1.4 * sc]];
        }
      }
    }
    const arm = b.g.userData.arm;
    if (b.path.length) {
      const [tx, tz] = b.path[0];
      const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz), sp = st.botSpeed;
      if (d < sp * dt + 0.03) { b.x = tx; b.z = tz; b.path.shift(); }
      else { b.x += (dx / d) * sp * dt; b.z += (dz / d) * sp * dt; b.ry = Math.atan2(dx, dz); }
      arm.rotation.x = -0.5; arm.scale.z = 1;
    } else if (tv) {
      b.ry = Math.atan2(tv.d.x - b.x, tv.d.z - b.z);
      arm.rotation.x = -0.9 + Math.sin(G.time * 26) * 0.25; arm.scale.z = 1.4 + Math.sin(G.time * 26) * 0.2;
      b.scrT -= dt;
      if (b.scrT <= 0) {
        b.scrT = 0.25;
        const alive = [...tv.stains.values()].filter((s) => !s.dead);
        if (alive.length) {
          const sv = pick(alive);
          applyHit(tv, sv, st.botDps * 0.25, true);
          burst(sv.wp, STAIN[sv.k].col, 2, 1, 0.02, 0.35);
          if (Math.random() < 0.3) AU.scrape(0.5, sv.wp);
        }
      }
    }
    b.g.position.set(b.x, 0, b.z);
    b.g.rotation.y = b.ry;
  }
}

// ============================================================ other players & visitors
function makeOther(id, name, color) {
  const av = buildAvatar({ shirt: 0xe8eef8, pants: new THREE.Color(color || '#ff2e88').getHex(), skin: 0xf1c27d, glove: 0xffd21f, player: true });
  scene.add(av.g);
  const o = { id, name, color, av, pos: new THREE.Vector3(0, 0, 0), tgt: new THREE.Vector3(), ry: 0, sc: 0, e: 0, lvl: 1, tc: 0, bots: [], botViews: [], label: makeLabel('', name), first: true, move: 0 };
  return o;
}
function removeOther(id) {
  const o = G.others.get(id);
  if (!o) return;
  scene.remove(o.av.g);
  for (const b of o.botViews) scene.remove(b);
  removeLabel(o.label);
  G.others.delete(id);
}
function onPlayers(list) {
  const seen = new Set();
  for (const a of list) {
    const [id, name, color, hat, fork, lvl, x, y, z, ry, , sc, bots, e, tc] = a;
    if (id === G.myId) continue;
    seen.add(id);
    let o = G.others.get(id);
    if (!o || o.color !== color) { if (o) removeOther(id); o = makeOther(id, name, color); G.others.set(id, o); }
    o.name = String(name || '?').slice(0, 16); o.lvl = lvl | 0; o.tc = tc | 0;
    o.label.nm.textContent = o.name + ' · ' + o.lvl;
    if (Number.isFinite(x)) { o.tgt.set(x, y || 0, z); if (o.first) { o.pos.copy(o.tgt); o.first = false; } }
    o.ry = +ry || 0; o.sc = sc; o.e = e;
    o.bots = Array.isArray(bots) ? bots.slice(0, 12) : [];
    setAvatarHat(o.av, HATS.some((h) => h.id === hat) ? hat : 'none');
    setAvatarFork(o.av, FORKS[fork] ? fork : 0);
  }
  for (const id of [...G.others.keys()]) if (!seen.has(id)) removeOther(id);
}
function updOthers(dt) {
  const k = 1 - Math.exp(-dt * 12);
  for (const o of G.others.values()) {
    const before = _v.copy(o.pos);
    const px = before.x, pz = before.z;
    o.pos.lerp(o.tgt, k);
    const sp = Math.hypot(o.pos.x - px, o.pos.z - pz) / Math.max(dt, 1e-4);
    o.move = lerp(o.move, clamp(sp / 4, 0, 1), 0.2);
    o.av.g.position.copy(o.pos);
    o.av.g.rotation.y = o.ry + Math.PI;
    poseAvatar(o.av, { move: o.move, scrub: !!o.sc, wave: !!o.e }, G.time + o.id.length, dt);
    if (o.av.fork === GOLD_IDX && Math.random() < 0.3) { _v2.set(0, 0, 0); o.av.forkSlot.getWorldPosition(_v2); PFX.spawn(_v2.x, _v2.y, _v2.z, rand(-0.3, 0.3), rand(0.3, 1), rand(-0.3, 0.3), 0xffd54a, 0.025, 0.6, -0.5); }
    _v2.set(o.pos.x, o.pos.y + 2.15, o.pos.z);
    placeLabel(o.label, _v2, 40, dt);
    while (o.botViews.length < o.bots.length) { const g = buildBot(o.color); scene.add(g); o.botViews.push(g); }
    while (o.botViews.length > o.bots.length) scene.remove(o.botViews.pop());
    o.bots.forEach((b, i) => {
      const g = o.botViews[i];
      g.position.x = lerp(g.position.x, +b[0] || 0, k); g.position.z = lerp(g.position.z, +b[1] || 0, k);
      g.rotation.y = +b[2] || 0;
      const arm = g.userData.arm;
      if (b[3]) { arm.rotation.x = -0.9 + Math.sin(G.time * 26 + i) * 0.25; arm.scale.z = 1.4; } else { arm.rotation.x = -0.5; arm.scale.z = 1; }
    });
  }
}
function makeNpc(id, seed, x, z) {
  const r = rng32(seed);
  const name = NPC_NAMES[Math.floor(r() * NPC_NAMES.length)];
  const shirt = new THREE.Color().setHSL(r(), 0.55 + r() * 0.3, 0.45 + r() * 0.15).getHex();
  const pants = new THREE.Color().setHSL(r(), 0.3, 0.2 + r() * 0.2).getHex();
  const skin = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac][Math.floor(r() * 5)];
  const av = buildAvatar({ shirt, pants, skin, glove: skin, hair: Math.floor(r() * 6) });
  const fat = 1 + r() * 0.35;
  av.torso.scale.set(fat, 1, fat);
  av.g.scale.setScalar(0.92 + r() * 0.16);
  av.g.position.set(x, 0, z);
  scene.add(av.g);
  const n = { id, av, label: makeLabel('npc', name), tx: x, tz: z, try: 0, st: 0, move: 0, seed, voice: 180 + r() * 220 };
  G.npcs.set(id, n);
  return n;
}
function onNpcs(list) {
  const seen = new Set();
  for (const [id, seed, x, z, ry, st] of list) {
    seen.add(id);
    let n = G.npcs.get(id);
    if (!n) n = makeNpc(id, seed, x, z);
    n.tx = x; n.tz = z; n.try = ry; n.st = st;
  }
  for (const [id, n] of G.npcs) if (!seen.has(id)) { scene.remove(n.av.g); removeLabel(n.label); G.npcs.delete(id); }
}
function updNpcs(dt) {
  const k = 1 - Math.exp(-dt * 10);
  for (const n of G.npcs.values()) {
    const p = n.av.g.position;
    const px = p.x, pz = p.z;
    p.x = lerp(p.x, n.tx, k); p.z = lerp(p.z, n.tz, k);
    let dr = n.try - n.av.g.rotation.y;
    dr = ((dr + Math.PI) % TAU + TAU) % TAU - Math.PI;
    n.av.g.rotation.y += dr * Math.min(1, dt * 10);
    const sp = Math.hypot(p.x - px, p.z - pz) / Math.max(dt, 1e-4);
    n.move = lerp(n.move, clamp(sp / 2.2, 0, 1), 0.2);
    poseAvatar(n.av, { move: n.move, sit: n.st === 1, shake: n.st === 1 }, G.time + n.seed % 100, dt);
    if (n.st === 1 && Math.random() < dt * 3) stinkPuff(_v.set(p.x, 0.9, p.z));
    _v2.set(p.x, 2.0 * n.av.g.scale.y + (n.st === 1 ? -0.3 : 0), p.z);
    placeLabel(n.label, _v2, 16, dt);
  }
}

// ============================================================ messages from host
function onFx(m) {
  const p = Array.isArray(m.p) ? _v.set(+m.p[0] || 0, +m.p[1] || 0, +m.p[2] || 0).clone() : null;
  if (m.k === 'fart' && p) { setTimeout(() => { AU.fart(p); for (let i = 0; i < 10; i++) stinkPuff(p, true); }, rand(500, 1300)); }
  else if (m.k === 'flush' && p && m.from !== G.myId) AU.flush(p, 0.7);
  else if (m.k === 'wave' && m.from !== G.myId) { const o = G.others.get(m.from); if (o) AU.babble(o.pos.clone().setY(1.6), 4, 320); }
}
function onSay(m) {
  const n = G.npcs.get(m.nid);
  const arr = m.k === 0 ? SAY_IN : m.k === 1 ? SAY_OUT : SAY_POKE;
  const txt = arr[m.i];
  if (!n || !txt) return;
  labelSay(n.label, txt, 3);
  AU.babble(n.av.g.position.clone().setY(1.6), Math.min(8, 2 + (txt.length >> 2)), n.voice);
}
function onKb(v) {
  if (!Array.isArray(v)) return;
  me.kb.x += clamp(+v[0] || 0, -15, 15); me.kb.z += clamp(+v[2] || 0, -15, 15);
  me.vel.y = Math.max(me.vel.y, clamp(+v[1] || 0, 0, 8)); me.ground = false;
  me.shake = 0.35;
  AU.ouch();
}
function setEvent(k, d, silent) {
  if (k === 'end' || k === 'boss_win' || k === 'boss_fail') {
    if (k === 'boss_fail') { banner('ПОТОП!', 'Засор века победил. Осторожно, скользко'); G.flood = 12; AU.flush(camera.position.clone(), 1); }
    if (k === 'boss_win') { const tv = G.toilets.get(BOSS_ID); if (tv) tv.sink = true; }
    if (k === 'boss_fail') { const tv = G.toilets.get(BOSS_ID); if (tv) { for (const sv of tv.stains.values()) tv.g.remove(sv.m); tv.stains.clear(); tv.sink = true; } }
    G.event = null;
    return;
  }
  const E = EVENTS[k];
  if (!E) return;
  G.event = { k, end: G.time + d };
  if (!silent) { banner(E.name, E.desc, k === 'goldrush' ? 'gold' : ''); if (k === 'boss') AU.siren(); else AU.notify(); }
}
function onAnn(m) {
  if (m.from === G.myId) return;
  const name = String(m.name || 'Кто-то').slice(0, 16);
  if (m.k === 'gold') { banner(name.toUpperCase() + ' ПОЛУЧИЛ ЗОЛОТУЮ ВИЛКУ', 'Почтите минутой молчания все 10 000 унитазов', 'gold'); AU.choir(); }
  else if (m.k === 'lvl') feed(name + ' достиг ' + (m.v | 0) + ' уровня');
  else if (m.k === 'mile') feed(name + ' почистил ' + fmt(m.v) + ' унитазов!', 'gold');
}
function onHostLost(why) {
  if (NET.mode !== 'client') return;
  NET.leave();
  feed((why || 'Связь с хостом потеряна') + ' — продолжаешь один', 'pink');
  for (const id of [...G.others.keys()]) removeOther(id);
  startLocal(G.loc);
}
function startLocal(loc) {
  NET.server = new Server(loc);
  G.myId = 'H';
  NET.sendToHost({ t: 'hi', s: myState() });
}
function clientHandle(m) {
  if (!m || typeof m.t !== 'string') return;
  G.lastHost = G.time;
  if (m.t !== 'ps' && m.t !== 'np' && m.t !== 'th') { (G.log || (G.log = [])).push([+G.time.toFixed(2), m.t]); if (G.log.length > 40) G.log.shift(); }
  switch (m.t) {
    case 'wel': G.myId = m.id; loadWorld(m); break;
    case 'loc': loadWorld(m); feed('Локация: ' + LOCS[m.loc].name, 'gold'); break;
    case 'tsp': { const tv = G.toilets.get(m.tid); if (tv && Array.isArray(m.st)) setStains(tv, m.st); break; }
    case 'th': if (Array.isArray(m.u)) onTh(m.u); break;
    case 'cl': onCleaned(m); break;
    case 'ps': if (Array.isArray(m.p)) onPlayers(m.p); break;
    case 'np': if (Array.isArray(m.n)) onNpcs(m.n); break;
    case 'ev': setEvent(m.k, +m.d || 0); break;
    case 'addT': if (m.d) addToilet(m.d, []); break;
    case 'rmT': removeToilet(m.id); break;
    case 'kb': onKb(m.v); break;
    case 'chat': addChat(m.name, m.m, m.from); break;
    case 'tp': if (m.from !== G.myId) spawnRoll(new THREE.Vector3().fromArray(m.p), new THREE.Vector3().fromArray(m.v), m.from); break;
    case 'say': onSay(m); break;
    case 'fx': onFx(m); break;
    case 'ann': onAnn(m); break;
    case 'join': if (m.id !== G.myId) { feed(String(m.name).slice(0, 16) + ' зашёл в сортир', 'pink'); AU.notify(); } break;
    case 'left': feed(String(m.name).slice(0, 16) + ' ушёл'); removeOther(m.id); break;
    case 'full': setNetMsg('Комната заполнена (8 игроков)', 'err'); break;
  }
}
function myState() {
  const st = stats();
  return {
    n: S.name, c: S.color, h: S.hat, f: S.fork, l: S.level,
    x: +me.pos.x.toFixed(2), y: +me.pos.y.toFixed(2), z: +me.pos.z.toFixed(2), ry: +me.yaw.toFixed(2), rx: +me.pitch.toFixed(2),
    sc: me.scrub ? 1 : 0, b: myBots.map((b) => [+b.x.toFixed(2), +b.z.toFixed(2), +b.ry.toFixed(2), b.path.length ? 0 : b.tid != null ? 1 : 0]),
    e: me.wave > 0 ? 1 : 0, tc: S.toilets, dps: Math.round(myDps()), gm: st.goldMult,
  };
}

// ============================================================ per-frame client update
function updToilets(dt) {
  for (const tv of G.toilets.values()) {
    if (tv.boss) {
      if (tv.sink) { tv.rise = Math.max(0, tv.rise - dt * 0.8); if (tv.rise <= 0 && !G.toilets.has(-1)) { /* removed by host */ } }
      else tv.rise = Math.min(1, tv.rise + dt * 0.7);
      tv.g.position.y = -2.2 * (1 - tv.rise) + (tv.rise < 1 ? Math.sin(G.time * 40) * 0.03 : 0);
      tv.g.updateMatrixWorld(true);
      for (const sv of tv.stains.values()) sv.m.getWorldPosition(sv.wp);
      if (tv.rise < 1 && Math.random() < 0.5) burst(_v.set(tv.d.x + rand(-1.5, 1.5), 0.05, tv.d.z + rand(-1.5, 1.5)), 0x8a6a3c, 2, 1.5, 0.06, 0.6);
    }
    if (tv.shine > 0) { tv.shine -= dt; }
    const alive = aliveStains(tv);
    if (alive) {
      tv.puffT -= dt * Math.min(3, alive * 0.5);
      if (tv.puffT <= 0) { tv.puffT = rand(0.6, 1.4); stinkPuff(_v.set(tv.d.x, 0.55 * (tv.d.scale || 1), tv.d.z)); }
    }
    for (const sv of tv.stains.values()) {
      if (sv.dead) continue;
      sv.grow = Math.min(1, sv.grow + dt * 4);
      sv.hitT = Math.max(0, sv.hitT - dt);
      const f = (0.35 + 0.65 * clamp(sv.hp / sv.mhp, 0, 1)) * (sv.grow < 1 ? 1.2 * Math.sin(sv.grow * Math.PI * 0.85) + 0.0001 : 1);
      const wob = sv.hitT > 0 ? 1 + Math.sin(sv.hitT * 80) * 0.18 : 1;
      const b = sv.m.userData.base;
      sv.m.scale.set(b.x * f * wob, b.y * f / wob, b.z * f * wob);
      if (sv.k === 'gold' && Math.random() < dt * 4) PFX.spawn(sv.wp.x + rand(-0.05, 0.05), sv.wp.y + 0.05, sv.wp.z + rand(-0.05, 0.05), 0, 0.6, 0, 0xffe066, 0.02, 0.6, -0.3);
    }
  }
}
function updStink(dt) {
  let ex = 0;
  for (const tv of G.toilets.values()) {
    const alive = aliveStains(tv);
    if (!alive) continue;
    const sc = tv.d.scale || 1;
    const d = Math.hypot(tv.d.x - me.pos.x, tv.d.z - me.pos.z) / sc;
    if (d < 2.6) ex = Math.max(ex, Math.min(1, alive * 0.14) * (1 - d / 2.6));
  }
  for (const n of G.npcs.values()) if (n.st === 1) { const d = n.av.g.position.distanceTo(me.pos); if (d < 2.4) ex = Math.max(ex, 0.8 * (1 - d / 2.4)); }
  ex *= 1 - stats().stinkRes;
  G.stink = lerp(G.stink, ex, Math.min(1, dt * 2.5));
}
function updMarks() {
  const on = PL('nose') > 0 && G.mode === 'play';
  for (const tv of G.toilets.values()) {
    let mk = G.marks.get(tv.id);
    const show = on && aliveStains(tv) > 0 && Math.hypot(tv.d.x - me.pos.x, tv.d.z - me.pos.z) > 3;
    if (!show) { if (mk) mk.style.display = 'none'; continue; }
    if (!mk) { mk = document.createElement('div'); mk.className = 'mark'; LAB_EL.appendChild(mk); G.marks.set(tv.id, mk); }
    _lp.set(tv.d.x, 1.2 * (tv.d.scale || 1), tv.d.z).project(camera);
    if (_lp.z > 1) { mk.style.display = 'none'; continue; }
    mk.style.display = '';
    mk.style.transform = `translate(${((_lp.x * 0.5 + 0.5) * innerWidth).toFixed(0)}px,${((-_lp.y * 0.5 + 0.5) * innerHeight).toFixed(0)}px) translate(-50%,-50%) rotate(45deg)`;
  }
}
function clientUpdate(dt) {
  if (!G.lay) return;
  if (G.room) animateRoom(G.room, G.time);
  if (G.mode === 'play') {
    movePlayer(dt);
    me.pokeCD -= dt; me.throwCD -= dt; me.wave = Math.max(0, me.wave - dt);
    G.adren = Math.max(0, G.adren - dt);
    G.comboT = Math.max(0, G.comboT - dt);
    if (G.comboT <= 0) G.combo = 0;
    const active = me.scrub && (G.locked || G.freeLook) && !G.pauseOpen && !G.chatOpen && !G.cerOpen;
    if (active) {
      me.strokeT += dt * stats().rate * (1 - 0.35 * G.stink);
      let n = 0;
      while (me.strokeT >= 1 && n++ < 5) { me.strokeT -= 1; stroke(); }
    } else me.strokeT = Math.min(me.strokeT, 1);
    if (!active || Math.random() < 0.3) G.aim = aimStain();
    updateCamera(dt);
    updateViewmodel(dt);
    updBots(dt);
    updStink(dt);
    if (me.av) {
      me.av.g.visible = G.third;
      me.av.g.position.copy(me.pos); me.av.g.rotation.y = me.yaw + Math.PI;
      setAvatarHat(me.av, S.hat); setAvatarFork(me.av, S.fork);
      poseAvatar(me.av, { move: clamp(Math.hypot(me.vel.x, me.vel.z) / 4, 0, 1), scrub: active, wave: me.wave > 0 }, G.time, dt);
    }
    if (FORKS[S.fork].golden && Math.random() < 0.4 && G.third && me.av) { me.av.forkSlot.getWorldPosition(_v2); PFX.spawn(_v2.x, _v2.y, _v2.z, rand(-0.3, 0.3), rand(0.3, 1), rand(-0.3, 0.3), 0xffd54a, 0.025, 0.6, -0.5); }
    G.stT -= dt;
    if (G.stT <= 0) { G.stT = 1 / 12; NET.sendToHost({ t: 'st', s: myState() }); }
    G.hitT -= dt;
    if (G.hitT <= 0 && G.hitQ.length) { G.hitT = 0.08; NET.sendToHost({ t: 'hit', h: G.hitQ.splice(0) }); }
    if (NET.mode === 'client' && G.time - G.lastHost > 10) onHostLost('Хост не отвечает');
  } else {
    // menu: slow orbit around the room
    const t = G.time * 0.08, R = Math.min(G.lay.W, G.lay.D) * 0.32;
    camera.position.set(Math.sin(t) * R, 2.2 + Math.sin(t * 2) * 0.2, Math.cos(t) * R + G.lay.D * 0.12);
    camera.lookAt(0, 0.7, -G.lay.D * 0.1);
    camera.updateMatrixWorld();
  }
  updToilets(dt);
  updOthers(dt);
  updNpcs(dt);
  updRolls(dt);
  PFX.update(dt); CLOUD.update(dt);
  updatePops(dt);
  updMarks();
  if (G.flood > 0) { G.flood -= dt; G.floodMesh.position.y = 0.07 * Math.min(1, G.flood / 2, (12 - G.flood) * 2); }
  else if (G.floodMesh) G.floodMesh.position.y = -1;
}
