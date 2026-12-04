
// ============================================================ host simulation (authoritative world)
const BOSS_ID = 900;
const EVENTS = {
  rush: { name: 'ЧАС ПИК', desc: 'Посетители бегут толпой. Монеты ×1,5', dur: 35 },
  shawarma: { name: 'ШАУРМА-ФЕСТ', desc: 'Вся грязь — зелёная слизь. Монеты ×2', dur: 40 },
  goldrush: { name: 'ЗОЛОТАЯ ЛИХОРАДКА', desc: 'Золотые какашки повсюду!', dur: 25 },
  boss: { name: 'ЗАСОР ВЕКА', desc: 'Гигантский унитаз! Почистите его вместе', dur: 75 },
};
class Server {
  constructor(locIdx) {
    this.players = new Map();
    this.t = 0;
    this.setLoc(locIdx, true);
  }
  setLoc(i, initial) {
    this.loc = i;
    this.L = LOCS[i];
    this.lay = layoutRoom(this.L);
    this.toilets = new Map();
    for (const d of this.lay.toilets) this.toilets.set(d.id, { ...d, stains: [], sid: 1, contrib: {}, n: 0, g: 0, busy: 0 });
    this.npcs = []; this.nid = 1;
    this.event = null; this.evT = rand(70, 100); this.rmBoss = 0;
    this.spawnT = 0.5; this.ambT = 5;
    this.cleaned = 0;
    this.dq = new Map();
    this.sendT = 0;
    for (const t of this.toilets.values()) if (Math.random() < 0.65) this.dirty(t, randi(2, 4), true);
    if (!initial) this.broadcast({ t: 'loc', ...this.snapshot() });
  }
  broadcast(m) { NET.broadcast(m); }
  goldMult() {
    let s = 0, n = 0;
    for (const p of this.players.values()) { s += p.gm || 1; n++; }
    return n ? s / n : 1;
  }
  dirty(t, count, silent) {
    const tier = this.L.tier, ev = this.event && this.event.k;
    for (let i = 0; i < count && t.stains.length < (t.boss ? 18 : 9); i++) {
      let k;
      const goldCh = 0.012 * (ev === 'goldrush' ? 12 : 1) * this.goldMult();
      if (Math.random() < goldCh) k = 'gold';
      else if (ev === 'shawarma') k = Math.random() < 0.75 ? 'slime' : 'poo';
      else {
        const q = Math.random();
        k = q < 0.36 ? 'poo' : q < 0.58 ? 'pee' : q < 0.7 ? 'turd' : q < 0.82 ? 'slime' : q < 0.9 ? 'gum' : tier >= 3 ? 'mold' : 'poo';
      }
      if (k === 'turd' && (t.kind === 'squat' || t.stains.some((s) => s.k === 'turd'))) k = 'poo';
      const sid = t.sid++;
      const r = rng32((sid * 7919) ^ (t.id * 104729) ^ randi(1, 1e9));
      const spot = stainSpot(t.kind, k, r);
      const D = STAIN[k];
      let hp = stainHp(tier) * D.hp * rand(0.85, 1.15);
      if (t.boss) hp *= t.hpMul;
      const s = D.flat && spot.p[1] > 0.05 ? rand(0.03, 0.045) : rand(D.s[0], D.s[1]) * (spot.p[1] < 0.05 && !D.flat ? 1.4 : 1);
      t.stains.push({ id: sid, k, p: spot.p.map((v) => +v.toFixed(3)), n: spot.n.map((v) => +v.toFixed(3)), s: +s.toFixed(3), hp, mhp: hp });
      t.n++;
      if (k === 'gold') t.g++;
    }
    if (!silent) this.broadcast({ t: 'tsp', tid: t.id, st: t.stains });
  }
  snapshot() {
    return {
      loc: this.loc,
      T: [...this.toilets.values()].map((t) => ({ d: { id: t.id, x: t.x, z: t.z, rot: t.rot, kind: t.kind, scale: t.scale, boss: !!t.boss }, st: t.stains })),
      ev: this.event ? { k: this.event.k, d: this.event.t } : null,
    };
  }
  handle(from, m) {
    if (!m || typeof m.t !== 'string') return;
    switch (m.t) {
      case 'hi': {
        const isNew = !this.players.has(from);
        this.players.set(from, { ...(m.s || {}) });
        NET.sendTo(from, { t: 'wel', id: from, ...this.snapshot() });
        if (isNew && from !== 'H') this.broadcast({ t: 'join', id: from, name: String((m.s && m.s.n) || '?').slice(0, 16) });
        break;
      }
      case 'st': { let p = this.players.get(from); if (!p) this.players.set(from, (p = {})); Object.assign(p, m.s || {}); break; }
      case 'hit': if (Array.isArray(m.h)) this.onHit(from, m.h.slice(0, 200)); break;
      case 'push': if (typeof m.tgt === 'string' && Array.isArray(m.v)) NET.sendTo(m.tgt, { t: 'kb', v: m.v.slice(0, 3).map(Number), from }); break;
      case 'npoke': this.pokeNpc(m.nid, m.v); break;
      case 'tp': if (Array.isArray(m.p) && Array.isArray(m.v)) this.broadcast({ t: 'tp', from, p: m.p.slice(0, 3).map(Number), v: m.v.slice(0, 3).map(Number) }); break;
      case 'chat': this.broadcast({ t: 'chat', from, name: this.pname(from), m: String(m.m || '').slice(0, 90) }); break;
      case 'ann': this.broadcast({ t: 'ann', from, k: String(m.k), name: this.pname(from), v: Number(m.v) || 0 }); break;
      case 'fx': this.broadcast({ t: 'fx', k: String(m.k), p: Array.isArray(m.p) ? m.p.slice(0, 3).map(Number) : null, from }); break;
    }
  }
  pname(id) { const p = this.players.get(id); return String((p && p.n) || 'Кто-то').slice(0, 16); }
  removePlayer(id) {
    if (!this.players.has(id)) return;
    const name = this.pname(id);
    this.players.delete(id);
    this.broadcast({ t: 'left', id, name });
  }
  onHit(from, list) {
    for (const h of list) {
      if (!Array.isArray(h)) continue;
      const [tid, sid, dmg] = h;
      const t = this.toilets.get(tid);
      if (!t || !(dmg > 0)) continue;
      const i = t.stains.findIndex((s) => s.id === sid);
      if (i < 0) continue;
      const st = t.stains[i];
      const d = Math.min(dmg, st.hp);
      st.hp -= d;
      t.contrib[from] = (t.contrib[from] || 0) + d;
      let q = this.dq.get(tid);
      if (!q) this.dq.set(tid, (q = new Set()));
      q.add(sid);
      if (st.hp <= st.mhp * 1e-3) {
        st.hp = 0;
        t.stains.splice(i, 1);
        if (!t.stains.length) this.clean(t);
      }
    }
  }
  flushTh() {
    if (!this.dq.size) return;
    const u = [];
    for (const [tid, set] of this.dq) {
      const t = this.toilets.get(tid);
      for (const sid of set) { const st = t && t.stains.find((s) => s.id === sid); u.push([tid, sid, st ? +st.hp.toPrecision(5) : 0]); }
    }
    this.dq.clear();
    this.broadcast({ t: 'th', u });
  }
  clean(t) {
    this.flushTh();
    const tot = Object.values(t.contrib).reduce((a, b) => a + b, 0) || 1;
    const c = {};
    for (const [pid, v] of Object.entries(t.contrib)) c[pid] = +(v / tot).toFixed(3);
    this.broadcast({ t: 'cl', tid: t.id, c, n: t.n, g: t.g, tier: this.L.tier, boss: !!t.boss, ev: (this.event && this.event.k) || '' });
    t.contrib = {}; t.n = 0; t.g = 0;
    this.cleaned++;
    if (t.boss) this.endBoss(true);
  }
  // ---------- visitors
  approach(t) {
    const fx = Math.sin(t.rot), fz = Math.cos(t.rot);
    const side = Math.abs(t.rot) > 0.1;
    const aisle = side ? [t.x + fx * 2.2, t.z] : [t.x, t.z + 2.2];
    return { aisle, front: [t.x + fx * 0.95, t.z + fz * 0.95], seat: [t.x + fx * 0.12, t.z + fz * 0.12] };
  }
  spawnNpc() {
    const free = [...this.toilets.values()].filter((t) => !t.boss && !t.busy && t.stains.length < 7);
    if (!free.length) return false;
    free.sort((a, b) => a.stains.length - b.stains.length + rand(-1.5, 1.5));
    const t = free[0];
    t.busy = 1;
    const ap = this.approach(t), door = this.lay.door;
    const n = {
      id: this.nid++, seed: randi(1, 1e9), x: door.x + rand(-0.4, 0.4), z: door.z, ry: Math.PI, st: 0, tid: t.id,
      path: [[door.x, door.z - 1.2], ap.aisle, ap.front, ap.seat], back: [ap.front, ap.aisle, [door.x, door.z - 1.2], [door.x, door.z + 0.4]],
      t: 0, sp: rand(1.5, 2.2) * (this.event && this.event.k === 'rush' ? 1.7 : 1), kx: 0, kz: 0,
    };
    this.npcs.push(n);
    if (Math.random() < 0.45) this.say(n, 0);
    return true;
  }
  say(n, kind) {
    const arr = kind === 0 ? SAY_IN : kind === 1 ? SAY_OUT : SAY_POKE;
    this.broadcast({ t: 'say', nid: n.id, k: kind, i: randi(0, arr.length - 1) });
  }
  pokeNpc(nid, v) {
    const n = this.npcs.find((q) => q.id === nid);
    if (!n || !Array.isArray(v)) return;
    n.kx += clamp(+v[0] || 0, -12, 12); n.kz += clamp(+v[1] || 0, -12, 12);
    if (n.st === 1) {
      const t = this.toilets.get(n.tid);
      if (t) { this.dirty(t, randi(1, 2)); t.busy = 0; }
      n.st = 3; n.path = n.back.map((p) => [...p]);
    }
    this.say(n, 2);
  }
  updNpcs(dt) {
    const W = this.lay.W, D = this.lay.D;
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const n = this.npcs[i];
      if (n.kx || n.kz) {
        n.x = clamp(n.x + n.kx * dt, -W / 2 + 0.3, W / 2 - 0.3); n.z = clamp(n.z + n.kz * dt, -D / 2 + 0.3, D / 2 - 0.1);
        const f = Math.pow(0.02, dt); n.kx *= f; n.kz *= f;
        if (Math.abs(n.kx) + Math.abs(n.kz) < 0.05) n.kx = n.kz = 0;
      }
      if (n.st === 1) {
        n.t -= dt;
        if (n.t <= 0) {
          const t = this.toilets.get(n.tid);
          if (t) {
            this.dirty(t, randi(2, 3 + Math.min(3, this.L.tier >> 1)));
            t.busy = 0;
            if (Math.random() < 0.55) this.broadcast({ t: 'fx', k: 'flush', p: [t.x, 0.5, t.z] });
          }
          n.st = 2; n.path = n.back.map((p) => [...p]);
          if (Math.random() < 0.5) this.say(n, 1);
        }
        continue;
      }
      const tgt = n.path[0];
      if (!tgt) {
        if (n.st === 0) {
          const t = this.toilets.get(n.tid);
          n.st = 1; n.t = rand(2.2, 3.6);
          if (t) { n.ry = t.rot; this.broadcast({ t: 'fx', k: 'fart', p: [t.x, 0.7, t.z] }); }
        } else this.npcs.splice(i, 1);
        continue;
      }
      const dx = tgt[0] - n.x, dz = tgt[1] - n.z, d = Math.hypot(dx, dz);
      const sp = n.sp * (n.st === 3 ? 1.9 : 1);
      if (d < sp * dt + 0.02) { n.x = tgt[0]; n.z = tgt[1]; n.path.shift(); }
      else { n.x += (dx / d) * sp * dt; n.z += (dz / d) * sp * dt; n.ry = Math.atan2(dx, dz); }
    }
  }
  // ---------- events & boss
  startEvent(k) {
    if (k === 'boss') return this.startBoss();
    const d = EVENTS[k].dur;
    this.event = { k, t: d };
    this.broadcast({ t: 'ev', k, d });
    if (k === 'goldrush') {
      const list = [...this.toilets.values()].filter((t) => !t.boss);
      for (let i = 0; i < 3; i++) this.dirty(pick(list), 1);
    }
  }
  startBoss() {
    let dps = 0;
    for (const p of this.players.values()) dps += Math.max(1, p.dps || 1);
    const dur = EVENTS.boss.dur;
    const total = Math.max(dps * dur * 0.45, stainHp(this.L.tier) * 40);
    const count = 14;
    const kind = this.L.kind === 'squat' || this.L.kind === 'bio' ? 'classic' : this.L.kind;
    const t = { id: BOSS_ID, x: 0, z: -0.4, rot: 0, kind, scale: 2.4, boss: true, stains: [], sid: 1, contrib: {}, n: 0, g: 0, busy: 1, hpMul: total / (count * stainHp(this.L.tier) * 1.3) };
    this.toilets.set(BOSS_ID, t);
    this.event = { k: 'boss', t: dur };
    this.broadcast({ t: 'addT', d: { id: t.id, x: t.x, z: t.z, rot: t.rot, kind: t.kind, scale: t.scale, boss: true } });
    this.dirty(t, count);
    this.broadcast({ t: 'ev', k: 'boss', d: dur });
  }
  endBoss(win) {
    if (!this.event || this.event.k !== 'boss') return;
    this.event = null;
    this.broadcast({ t: 'ev', k: win ? 'boss_win' : 'boss_fail', d: 0 });
    this.rmBoss = win ? 2.5 : 1.2;
    const t = this.toilets.get(BOSS_ID);
    if (t && !win) { t.stains = []; }
  }
  updEvent(dt) {
    if (this.rmBoss > 0) {
      this.rmBoss -= dt;
      if (this.rmBoss <= 0) { this.toilets.delete(BOSS_ID); this.broadcast({ t: 'rmT', id: BOSS_ID }); }
    }
    if (this.event) {
      this.event.t -= dt;
      if (this.event.t <= 0) {
        if (this.event.k === 'boss') this.endBoss(false);
        else { this.event = null; this.broadcast({ t: 'ev', k: 'end', d: 0 }); }
      }
      return;
    }
    if (this.toilets.has(BOSS_ID)) return;
    this.evT -= dt;
    if (this.evT <= 0) {
      this.evT = rand(80, 140);
      const opts = ['rush', 'shawarma', 'goldrush'];
      if (this.cleaned >= 12) opts.push('boss', 'boss');
      this.startEvent(pick(opts));
    }
  }
  packPlayers() {
    const out = [];
    for (const [id, p] of this.players) out.push([id, p.n, p.c, p.h, p.f, p.l, p.x, p.y, p.z, p.ry, p.rx, p.sc, p.b, p.e, p.tc]);
    return out;
  }
  update(dt) {
    this.t += dt;
    this.updNpcs(dt);
    const list = [...this.toilets.values()].filter((t) => !t.boss);
    const dirtyN = list.filter((t) => t.stains.length > 0).length;
    const incoming = this.npcs.filter((n) => n.st === 0 || n.st === 1).length;
    const target = Math.ceil(list.length * (this.event && this.event.k === 'rush' ? 0.95 : 0.72));
    const maxN = Math.min(list.length, 5 + this.players.size * 2);
    this.spawnT -= dt; this.ambT -= dt;
    if (this.spawnT <= 0 && this.npcs.length < maxN && dirtyN + incoming < target) {
      this.spawnT = this.spawnNpc() ? (this.event && this.event.k === 'rush' ? 0.35 : rand(0.6, 1.3)) : 0.5;
    } else if (this.ambT <= 0) {
      this.ambT = rand(6, 12);
      if (this.npcs.length < maxN) this.spawnNpc();
    }
    this.updEvent(dt);
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = 1 / 12;
      this.flushTh();
      this.broadcast({ t: 'ps', p: this.packPlayers() });
      this.broadcast({ t: 'np', n: this.npcs.map((n) => [n.id, n.seed, +n.x.toFixed(2), +n.z.toFixed(2), +n.ry.toFixed(2), n.st]) });
    }
  }
}
