
// ============================================================ UI: feed, banner, chat
function feed(text, cls = '') {
  const d = document.createElement('div');
  d.className = cls; d.textContent = text;
  const f = $('#feed');
  f.appendChild(d);
  while (f.children.length > 6) f.firstChild.remove();
  setTimeout(() => d.remove(), 6200);
}
let bannerT = null;
function banner(title, sub, cls = '') {
  const b = $('#banner');
  b.className = cls;
  b.innerHTML = '';
  const t = document.createElement('b'); t.textContent = title;
  const s = document.createElement('span'); s.textContent = sub || '';
  b.append(t, s);
  void b.offsetWidth;
  b.classList.add('show');
  clearTimeout(bannerT);
  bannerT = setTimeout(() => b.classList.remove('show'), 2700);
}
function addChat(name, text, from) {
  const d = document.createElement('div');
  const b = document.createElement('b');
  const o = G.others.get(from);
  b.textContent = String(name || '?').slice(0, 16) + ':';
  b.style.color = from === G.myId ? S.color : o ? o.color : '#fff';
  d.append(b, document.createTextNode(String(text).slice(0, 90)));
  const log = $('#chatLog');
  log.appendChild(d);
  while (log.children.length > 8) log.firstChild.remove();
  if (o) { labelSay(o.label, String(text).slice(0, 90), 4); AU.babble(o.pos.clone().setY(1.6), 4, 300); }
  else if (from !== G.myId) AU.notify();
}
function openChat() {
  if (G.chatOpen) return;
  G.chatOpen = true;
  const i = $('#chatIn');
  i.hidden = false; i.value = '';
  setTimeout(() => i.focus(), 0);
  for (const k in keys) keys[k] = false;
  me.scrub = false;
}
function closeChat(send) {
  const i = $('#chatIn');
  const txt = i.value.trim();
  i.blur(); i.hidden = true;
  G.chatOpen = false;
  if (send && txt) NET.sendToHost({ t: 'chat', m: txt.slice(0, 90) });
}
$('#chatIn').addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); closeChat(true); }
  else if (e.code === 'Escape') { e.preventDefault(); closeChat(false); }
});
function setNetMsg(t, cls = '') { const n = $('#netMsg'); n.textContent = t; n.className = 'net ' + cls; }

// ============================================================ HUD
let hudT = 0;
function goalInfo() {
  if (!S.forks.includes(GOLD_IDX)) return { label: 'ДО ЗОЛОТОЙ ВИЛКИ', txt: fmt(S.toilets) + ' / ' + fmt(GOLD_GOAL), f: S.toilets / GOLD_GOAL };
  return { label: 'ДО АЛМАЗНОЙ ВИЛКИ (+0,0051%)', txt: fmt(S.toilets) + ' / ' + fmt(1e6), f: S.toilets / 1e6 };
}
function updateHud(force) {
  if (!force && G.time - hudT < 0.1) return;
  hudT = G.time;
  const L = LOCS[G.loc];
  $('#hCoins').textContent = fmt(S.coins);
  G.earn = G.earn.filter((e) => G.time - e[0] < 30);
  const rate = G.earn.reduce((a, e) => a + e[1], 0) / Math.max(5, Math.min(30, G.time));
  $('#hSub').textContent = fmt(S.toilets) + ' ' + plural(S.toilets, 'унитаз', 'унитаза', 'унитазов') + ' · ' + fmt(rate) + ' монет/с';
  const gi = goalInfo();
  $('#hTop .gl span').textContent = gi.label;
  $('#hGoal').textContent = gi.txt;
  $('#hGoalFill').style.width = (clamp(gi.f, 0, 1) * 100).toFixed(2) + '%';
  $('#hLoc').textContent = L.name + ' · уровень грязи ' + L.tier + (NET.mode !== 'offline' ? ' · онлайн' : '');
  $('#hLvl').textContent = S.level;
  $('#hTitle').textContent = titleFor(S.level);
  $('#hXp').style.width = (clamp(S.xp / xpNeed(S.level), 0, 1) * 100).toFixed(1) + '%';
  const room = $('#hRoom');
  if (NET.mode !== 'offline') { room.hidden = false; room.innerHTML = 'Комната <b>' + esc(NET.code) + '</b> · ' + (G.others.size + 1) + ' ' + plural(G.others.size + 1, 'игрок', 'игрока', 'игроков'); }
  else room.hidden = true;
  const f = FORKS[S.fork], st = stats();
  $('#hFork').innerHTML = esc(f.name) + '<small>' + fmt1(st.power) + ' урона × ' + fmt1(st.rate) + '/с' + (st.bots ? ' · вилкоботов: ' + st.bots : '') + '</small>';
  $('#hForkIc').style.color = '#' + f.color.toString(16).padStart(6, '0');
  // target
  const tg = $('#tgt');
  const aim = G.aim;
  if (aim && !aim[1].dead && G.mode === 'play') {
    tg.hidden = false;
    $('#tName').textContent = STAIN[aim[1].k].name;
    $('#tFill').style.width = (clamp(aim[1].hp / aim[1].mhp, 0, 1) * 100).toFixed(0) + '%';
    $('#cross').classList.add('on');
  } else { tg.hidden = true; $('#cross').classList.remove('on'); }
  // combo
  const cb = $('#combo');
  if (G.combo >= 2) {
    cb.hidden = false;
    $('#cNum').textContent = '×' + G.combo;
    $('#cTxt').textContent = G.combo >= 25 ? 'НИНДЗЯ-САНТЕХНИК' : G.combo >= 10 ? 'ФАЯНСОВЫЙ БЕРСЕРК' : 'КОМБО';
    $('#cFill').style.width = (G.comboT / stats().comboWin * 100).toFixed(0) + '%';
  } else cb.hidden = true;
  // event
  const ev = $('#hEvent'), bb = $('#boss');
  if (G.event && G.event.k === 'boss') {
    ev.hidden = true;
    const tv = G.toilets.get(BOSS_ID);
    let hp = 0, mhp = 0;
    if (tv) for (const sv of tv.stains.values()) { hp += Math.max(0, sv.dead ? 0 : sv.hp); mhp += sv.mhp; }
    bb.hidden = false;
    $('#bossFill').style.width = (mhp ? (hp / mhp) * 100 : 0).toFixed(1) + '%';
    $('#bossTxt').textContent = 'Осталось ' + Math.max(0, Math.ceil(G.event.end - G.time)) + ' с · почистите вместе, иначе потоп';
  } else if (G.event) {
    bb.hidden = true; ev.hidden = false;
    const E = EVENTS[G.event.k];
    $('#hEvName').textContent = E.name + ' · ' + Math.max(0, Math.ceil(G.event.end - G.time)) + ' с';
    $('#hEvDesc').textContent = E.desc;
  } else { ev.hidden = true; bb.hidden = true; }
  $('#stink').style.opacity = (G.stink * 0.8).toFixed(2);
  // hints for new players
  const h = $('#hints');
  const showHints = S.toilets < 12 && !G.chatOpen;
  if (showHints) {
    h.hidden = false;
    h.innerHTML = '<kbd>ЛКМ</kbd> зажми и целься в грязь<br><kbd>WASD</kbd> ходить · <kbd>Shift</kbd> бег · <kbd>Пробел</kbd> прыжок<br><kbd>B</kbd> магазин · <kbd>F</kbd> кинуть рулон · <kbd>ПКМ</kbd> толкнуть<br><kbd>V</kbd> вид от 3-го лица · <kbd>G</kbd> помахать · <kbd>Enter</kbd> чат' + (G.freeLook ? '<br><kbd>Q</kbd>/<kbd>E</kbd> поворот (мышь не захвачена)' : '');
  } else h.hidden = true;
  $('#chat').style.bottom = showHints ? '120px' : '16px';
  renderPerkOffer();
}
function renderScoreboard() {
  const rows = [[G.myId, S.name, S.level, S.toilets, FORKS[S.fork].short, true]];
  for (const o of G.others.values()) rows.push([o.id, o.name, o.lvl, o.tc, FORKS[o.av.fork] ? FORKS[o.av.fork].short : '?', false]);
  rows.sort((a, b) => b[3] - a[3]);
  $('#board').innerHTML = '<h3>' + (NET.mode === 'offline' ? 'Ты один в сортире' : 'Комната ' + esc(NET.code)) + '</h3><table><thead><tr><th>Игрок</th><th class="num">Ур.</th><th class="num">Унитазы</th><th>Вилка</th></tr></thead><tbody>' +
    rows.map((r) => `<tr><td>${esc(r[1])}${r[5] ? ' (ты)' : ''}</td><td class="num">${r[2]}</td><td class="num">${fmt(r[3])}</td><td>${esc(r[4])}</td></tr>`).join('') + '</tbody></table>';
}

// ============================================================ perk choice (1/2/3 without leaving the game)
let offer = null, offerKey = '';
function makeOffer() {
  const pool = PERKS.filter((p) => PL(p.id) < p.max);
  if (!pool.length) {
    const bonus = coinPerStain(LOCS[G.loc].tier) * 40 * S.perkPending;
    S.coins += bonus; S.total += bonus; S.perkPending = 0;
    feed('Все перки собраны! Держи мешок монет: +' + fmt(bonus), 'gold');
    return null;
  }
  const out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(randi(0, pool.length - 1), 1)[0]);
  return out;
}
function renderPerkOffer() {
  const box = $('#perks');
  if (S.perkPending > 0 && G.mode === 'play' && !offer) offer = makeOffer();
  if (!offer || S.perkPending <= 0 || G.mode !== 'play') { box.hidden = true; offerKey = ''; return; }
  const key = offer.map((p) => p.id).join() + S.perkPending;
  box.hidden = false;
  if (key === offerKey) return;
  offerKey = key;
  box.innerHTML = '<div class="ph">Новый перк! Нажми 1, 2 или 3' + (S.perkPending > 1 ? ' · ещё ' + (S.perkPending - 1) : '') + '</div>' +
    offer.map((p, i) => `<button class="pcard" data-perk="${i}"><kbd>${i + 1}</kbd><b>${esc(p.name)}</b><span>${esc(p.desc)}</span><small>${PL(p.id)} → ${PL(p.id) + 1} из ${p.max}</small></button>`).join('');
}
function choosePerk(i) {
  if (!offer || !offer[i] || S.perkPending <= 0) return;
  const p = offer[i];
  S.perks[p.id] = PL(p.id) + 1;
  S.perkPending--;
  offer = null;
  AU.buy();
  feed('Перк: ' + p.name + ' (' + PL(p.id) + '/' + p.max + ')', 'pink');
  save();
  updateHud(true);
}
$('#perks').addEventListener('click', (e) => { const b = e.target.closest('[data-perk]'); if (b) choosePerk(+b.dataset.perk); });

// ============================================================ pause / shop
const TABS = [['up', 'Прокачка'], ['forks', 'Вилки'], ['perks', 'Перки'], ['hats', 'Гардероб'], ['locs', 'Локации'], ['room', 'Друзья'], ['ach', 'Достижения'], ['set', 'Настройки']];
let tab = 'up';
function openPause(t) {
  if (G.mode !== 'play' || G.cerOpen) return;
  if (t) tab = t;
  G.pauseOpen = true;
  me.scrub = false;
  for (const k in keys) keys[k] = false;
  $('#pause').hidden = false;
  if (document.pointerLockElement) document.exitPointerLock();
  renderPause();
}
function closePause() {
  G.pauseOpen = false;
  $('#pause').hidden = true;
  lock();
}
function renderPause() {
  $('#pCoins').textContent = fmt(S.coins);
  $('#tabs').innerHTML = TABS.map(([id, n]) => `<button data-tab="${id}" class="${id === tab ? 'on' : ''}">${n}${id === 'perks' && S.perkPending ? ' (' + S.perkPending + ')' : ''}</button>`).join('');
  const body = $('#tabBody');
  const html = { up: tabUp, forks: tabForks, perks: tabPerks, hats: tabHats, locs: tabLocs, room: tabRoom, ach: tabAch, set: tabSet }[tab]();
  body.innerHTML = html;
  if (tab === 'set') bindSettings();
}
function pips(l, max) { const n = Math.min(max, 20); const on = Math.round((l / max) * n); return '<div class="pips">' + Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('') + '</div>'; }
function tabUp() {
  const st = stats();
  return '<div class="grid">' + UPG.map((u) => {
    const L = UL(u.id), maxed = L >= u.max, cost = upCost(u);
    const locked = u.needs && !UL(u.needs);
    const cur = u.show(u.val(L)), nxt = maxed ? '' : u.show(u.val(L + 1));
    return `<div class="card ${locked ? 'lock' : ''}"><div class="h"><b>${esc(u.name)}</b><span>ур. ${L} / ${u.max}</span></div><p>${esc(u.desc)}</p>${pips(L, u.max)}<div class="v">${cur}${maxed ? '' : ' → <em>' + nxt + '</em>'}</div>` +
      (locked ? '<button class="btn" disabled>Сначала купи вилкобота</button>' : maxed ? '<button class="btn" disabled>Максимум</button>' : `<button class="btn ${S.coins >= cost ? 'teal' : ''}" data-buy="${u.id}" ${S.coins >= cost ? '' : 'disabled'}><svg class="ic"><use href="#i-coin"/></svg>${fmt(cost)}</button>`) + '</div>';
  }).join('') + `</div><p style="color:var(--muted);font-size:13px;margin:14px 0 0">Урон в секунду: <b style="color:var(--ink)">${fmt(myDps())}</b> · крит ${Math.round(st.crit * 100)}% · дальность ${fmt1(st.reach)} м · защита от вони ${Math.round(st.stinkRes * 100)}%</p>`;
}
function tabForks() {
  return '<div class="forks">' + FORKS.map((f, i) => {
    const owned = S.forks.includes(i), eq = S.fork === i, cost = forkCost(i);
    let btn;
    if (f.award) btn = owned ? (eq ? '<button class="btn gold" disabled>В руке</button>' : `<button class="btn gold" data-equip="${i}">Взять</button>`) : `<div class="gbar"><i style="width:${(clamp(S.toilets / GOLD_GOAL, 0, 1) * 100).toFixed(2)}%"></i></div><p>${fmt(S.toilets)} / ${fmt(GOLD_GOAL)} унитазов</p>`;
    else if (owned) btn = eq ? '<button class="btn" disabled>В руке</button>' : `<button class="btn teal" data-equip="${i}">Взять</button>`;
    else if (S.toilets < f.req) btn = `<button class="btn" disabled>Нужно ${fmt(f.req)} унитазов</button>`;
    else btn = `<button class="btn ${S.coins >= cost ? 'pink' : ''}" data-fork="${i}" ${S.coins >= cost ? '' : 'disabled'}><svg class="ic"><use href="#i-coin"/></svg>${fmt(cost)}</button>`;
    return `<div class="fcard ${eq ? 'eq' : ''} ${f.golden ? 'golden' : ''}">${forkSVG(f)}<b>${esc(f.name)}</b><p>${esc(f.desc)}</p><div class="pw">Сила ×${f.golden ? '300,015' : fmt1(f.power)}</div>${btn}</div>`;
  }).join('') + `<div class="fcard" style="opacity:.6"><svg viewBox="0 0 44 110"><use href="#i-fork" width="44" height="110" style="color:#9be7ff"/></svg><b>Алмазная вилка</b><p>1 000 000 унитазов. Чистит на 0,0051% быстрее. Говорят, её кто-то видел.</p><div class="pw">Сила ×300,0153</div><button class="btn" disabled>Скоро (лет через джва)</button></div></div>`;
}
function tabPerks() {
  return (S.perkPending ? `<p style="margin:0 0 12px;color:var(--gold)">Есть ${S.perkPending} невыбранных перков — вернись в игру и жми 1, 2 или 3.</p>` : '<p style="margin:0 0 12px;color:var(--muted)">Каждый новый уровень даёт выбор из трёх перков.</p>') +
    '<div class="grid">' + PERKS.map((p) => `<div class="card ${PL(p.id) ? '' : 'lock'}"><div class="h"><b>${esc(p.name)}</b><span>${PL(p.id)} / ${p.max}</span></div><p>${esc(p.desc)}</p>${pips(PL(p.id), p.max)}</div>`).join('') + '</div>';
}
function tabHats() {
  return '<div class="two"><div class="box"><h3>Шапка</h3><div class="hats">' + HATS.map((h) => {
    const ok = h.ok(S);
    return `<button class="hat ${S.hat === h.id ? 'on' : ''}" data-hat="${h.id}" ${ok ? '' : 'disabled'}><b>${esc(h.name)}</b><span>${ok ? (S.hat === h.id ? 'Надета' : 'Надеть') : esc(h.req)}</span></button>`;
  }).join('') + '</div></div><div class="box"><h3>Комбинезон и имя</h3><div class="swatches">' + COLORS.map((c) => `<button data-color="${c}" class="${S.color === c ? 'on' : ''}" style="background:${c}" aria-label="цвет ${c}"></button>`).join('') +
    `</div><label style="font-size:13px;color:var(--muted)" for="inName2">Имя</label><input id="inName2" class="field" maxlength="16" value="${esc(S.name)}"><p>Шапку и цвет видят друзья в комнате. Нажми <b>V</b> в игре, чтобы посмотреть на себя.</p></div></div>`;
}
function tabLocs() {
  const canPick = NET.mode !== 'client';
  return (canPick ? '' : '<p style="margin:0 0 12px;color:var(--muted)">Локацию выбирает хост комнаты.</p>') + '<div class="locs">' + LOCS.map((L, i) => {
    const ok = S.level >= L.lvl, cur = G.loc === i;
    const bg = L.outdoor ? 'linear-gradient(160deg,#79c8ff,#3a9a3c)' : `linear-gradient(160deg,${L.wall},${L.floor[0]})`;
    return `<div class="loccard ${cur ? 'cur' : ''}" style="background:${bg}"><b>${esc(L.name)}</b><span>Грязь ${L.tier} ур. · ${L.side * 2 + L.back} унитазов</span><span>Монеты за пятно: ${fmt(coinPerStain(L.tier))}</span>` +
      (cur ? '<button class="btn" disabled>Ты здесь</button>' : !ok ? `<button class="btn" disabled>Откроется на ${L.lvl} уровне</button>` : canPick ? `<button class="btn pink" data-loc="${i}">Поехали</button>` : '<button class="btn" disabled>Выбирает хост</button>') + '</div>';
  }).join('') + '</div>';
}
function inviteLink() { return /^https?:/.test(location.protocol) ? location.origin + location.pathname + '#' + NET.code : ''; }
function tabRoom() {
  const plist = '<div class="plist">' + [[S.name, S.color, S.level, ' (ты)']].concat([...G.others.values()].map((o) => [o.name, o.color, o.lvl, ''])).map(([n, c, l, y]) => `<div><i style="background:${esc(c)}"></i>${esc(n)}${y} · ур. ${l}</div>`).join('') + '</div>';
  if (NET.mode === 'offline') {
    return `<div class="two"><div class="box"><h3>Позвать друзей</h3><p>Открой комнату — получишь код из 4 букв. Друзья открывают эту же игру, вводят код и попадают к тебе в сортир. Каждый качается сам, а за общий унитаз награду получают все, кто тыкал.</p>${NET.available() ? '<button class="btn big teal" data-act="host">Открыть комнату</button>' : '<p style="color:var(--red)">В этом окне онлайн недоступен (WebRTC заблокирован). Открой файл игры в обычном браузере.</p>'}</div>` +
      `<div class="box"><h3>Зайти к другу</h3><p>Введи код его комнаты. Твой прогресс останется с тобой.</p><div class="join"><input id="inCode2" class="field" maxlength="4" placeholder="КОД" autocomplete="off" style="text-transform:uppercase;font:800 20px var(--disp);letter-spacing:.2em;text-align:center"><button class="btn big" data-act="join">Войти</button></div><div class="net" id="netMsg2"></div></div></div>`;
  }
  const link = inviteLink();
  return `<div class="two"><div class="box"><h3>${NET.mode === 'host' ? 'Ты хост' : 'Ты в гостях'}</h3><p>Код комнаты</p><div class="code">${esc(NET.code)}</div>${link ? `<p style="overflow-wrap:anywhere">Ссылка: ${esc(link)}</p><button class="btn teal" data-act="copy">Скопировать ссылку</button>` : '<p>Скажи друзьям код — пусть введут его в меню игры.</p>'}<button class="btn" data-act="leave">${NET.mode === 'host' ? 'Закрыть комнату' : 'Выйти из комнаты'}</button></div><div class="box"><h3>В сортире ${G.others.size + 1}</h3>${plist}<p>${NET.mode === 'host' ? 'Не сворачивай вкладку надолго — ты держишь мир для всех.' : ''}</p></div></div>`;
}
function tabAch() {
  const st = S.st;
  return '<div class="stat-list" style="margin-bottom:14px">' + [
    [fmt(S.toilets), 'унитазов'], [fmt(S.total), 'монет за всё время'], [fmt(st.stains), 'пятен'], [st.maxCombo, 'лучшее комбо'],
    [st.boss, 'засоров века'], [st.gold, 'золотых какашек'], [st.pokes, 'толчков'], [Math.floor(st.time / 60) + ' мин', 'в сортире'],
  ].map(([v, l]) => `<div><b>${v}</b>${l}</div>`).join('') + '</div><div class="ach">' + ACH.map((a) => `<div class="${S.ach[a.id] ? 'done' : ''}"><b>${S.ach[a.id] ? '✓ ' : ''}${esc(a.name)}</b><span>${esc(a.desc)}${a.coins ? ' · ' + fmt(a.coins) + ' монет' : ''}</span></div>`).join('') + '</div>';
}
function tabSet() {
  const row = (id, label, min, max, step, val, out) => `<div class="slider"><label for="${id}">${label}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output id="${id}o">${out}</output></div>`;
  return '<div class="box" style="max-width:620px">' + row('sSens', 'Чувствительность', 0.2, 3, 0.05, S.set.sens, fmt1(S.set.sens)) + row('sFov', 'Поле зрения', 60, 110, 1, S.set.fov, S.set.fov + '°') + row('sSfx', 'Звуки', 0, 1, 0.01, S.set.sfx, Math.round(S.set.sfx * 100) + '%') + row('sMus', 'Музыка', 0, 1, 0.01, S.set.music, Math.round(S.set.music * 100) + '%') +
    '<p>Прогресс хранится в этом браузере.</p><button class="btn" data-act="reset" id="bReset">Сбросить весь прогресс</button></div>';
}
function bindSettings() {
  const b = (id, key, fmtv, apply) => { const el = $('#' + id); el.addEventListener('input', () => { S.set[key] = +el.value; $('#' + id + 'o').textContent = fmtv(+el.value); apply && apply(); saveDirty = true; }); };
  b('sSens', 'sens', fmt1);
  b('sFov', 'fov', (v) => v + '°', () => { camera.fov = S.set.fov; camera.updateProjectionMatrix(); });
  b('sSfx', 'sfx', (v) => Math.round(v * 100) + '%', () => AU.setVol());
  b('sMus', 'music', (v) => Math.round(v * 100) + '%', () => AU.setVol());
}
let resetArmed = false;
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; resetArmed = false; renderPause(); } });
$('#tabBody').addEventListener('change', (e) => {
  if (e.target.id === 'inName2') { S.name = e.target.value.trim().slice(0, 16) || S.name; $('#inName').value = S.name; save(); }
});
$('#tabBody').addEventListener('click', async (e) => {
  const t = e.target.closest('button');
  if (!t || t.disabled) return;
  const d = t.dataset;
  if (d.buy) {
    const u = upDef(d.buy), c = upCost(u);
    if (S.coins >= c && UL(u.id) < u.max) { S.coins -= c; S.up[u.id] = UL(u.id) + 1; AU.buy(); checkAch(); save(); } else AU.denied();
  } else if (d.fork) {
    const i = +d.fork, c = forkCost(i);
    if (S.coins >= c && S.toilets >= FORKS[i].req) { S.coins -= c; S.forks.push(i); S.fork = i; AU.buy(); banner(FORKS[i].name.toUpperCase(), 'Сила ×' + fmt1(FORKS[i].power), 'gold'); save(); } else AU.denied();
  } else if (d.equip) { S.fork = +d.equip; AU.buy(); save(); }
  else if (d.hat) { S.hat = d.hat; AU.buy(); save(); }
  else if (d.color) { S.color = d.color; for (const b of myBots) scene.remove(b.g); myBots.length = 0; me.av && scene.remove(me.av.g); me.av = null; ensureMyAvatar(); AU.buy(); save(); }
  else if (d.loc) {
    const i = +d.loc;
    if (NET.mode !== 'client' && S.level >= LOCS[i].lvl && NET.server) { S.loc = i; save(); NET.server.setLoc(i); closePause(); }
  } else if (d.act === 'host') {
    t.disabled = true; t.textContent = 'Открываю…';
    try { await NET.host(); feed('Комната открыта: ' + NET.code, 'gold'); } catch (err) { feed(err.message, 'pink'); }
  } else if (d.act === 'join') {
    const code = ($('#inCode2').value || '').toUpperCase().trim();
    await joinRoom(code, (msg, cls) => { const n = $('#netMsg2'); if (n) { n.textContent = msg; n.className = 'net ' + (cls || ''); } });
  } else if (d.act === 'leave') {
    const wasClient = NET.mode === 'client';
    NET.leave();
    for (const id of [...G.others.keys()]) removeOther(id);
    if (wasClient) startLocal(LOCS[S.loc] && S.level >= LOCS[S.loc].lvl ? S.loc : 0);
    else if (NET.server) NET.server.players.forEach((_, id) => { if (id !== 'H') NET.server.players.delete(id); });
    feed('Ты снова один в сортире');
  } else if (d.act === 'copy') {
    try { await navigator.clipboard.writeText(inviteLink()); t.textContent = 'Скопировано'; } catch (err) { t.textContent = 'Не вышло — скопируй руками'; }
    return;
  } else if (d.act === 'reset') {
    if (!resetArmed) { resetArmed = true; t.textContent = 'Точно? Нажми ещё раз — всё пропадёт'; t.classList.add('pink'); return; }
    S = defaultSave(); save(); location.reload(); return;
  }
  renderPause();
  updateHud(true);
});
$('#bResume').addEventListener('click', closePause);

// ============================================================ golden fork ceremony
function ceremony() {
  G.cerOpen = true;
  me.scrub = false;
  if (document.pointerLockElement) document.exitPointerLock();
  $('#cer').hidden = false;
  AU.choir();
  const el = $('#cerNum');
  const t0 = performance.now();
  const tick = () => {
    const k = clamp((performance.now() - t0 - 900) / 3200, 0, 1);
    const v = 100 + 0.005 * (1 - Math.pow(1 - k, 3));
    el.textContent = v.toFixed(3).replace('.', ',') + '%';
    if (k < 1 && G.cerOpen) requestAnimationFrame(tick);
  };
  tick();
  for (let i = 0; i < 160; i++) PFX.spawn(me.pos.x + rand(-2, 2), me.pos.y + rand(2, 3.2), me.pos.z + rand(-2, 2), rand(-1, 1), rand(-1, 1), rand(-1, 1), pick([0xffc928, 0xffe066, 0xffffff, 0xff9d00]), rand(0.03, 0.06), rand(2, 4), -2, 0.99);
}
$('#bCer').addEventListener('click', () => { G.cerOpen = false; $('#cer').hidden = true; banner('ЗОЛОТАЯ ВИЛКА', '+0,005% к скорости. Оно того стоило', 'gold'); lock(); checkAch(); });

// ============================================================ input
function lock() {
  if (G.mode !== 'play') return;
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => { G.freeLook = true; });
  } catch (e) { G.freeLook = true; }
}
document.addEventListener('pointerlockchange', () => {
  G.locked = document.pointerLockElement === canvas;
  if (G.locked) G.freeLook = false;
  if (!G.locked && G.mode === 'play' && !G.pauseOpen && !G.cerOpen && !G.freeLook) openPause();
});
document.addEventListener('pointerlockerror', () => { G.freeLook = true; });
document.addEventListener('mousemove', (e) => {
  if (G.mode !== 'play' || G.pauseOpen || G.cerOpen) return;
  if (!G.locked && !G.freeLook) return;
  const s = 0.0022 * S.set.sens;
  me.yaw -= e.movementX * s;
  me.pitch = clamp(me.pitch - e.movementY * s, -1.5, 1.5);
});
canvas.addEventListener('mousedown', (e) => {
  AU.resume();
  if (G.mode !== 'play' || G.pauseOpen || G.cerOpen) return;
  if (!G.locked && !G.freeLook) { lock(); return; }
  if (e.button === 0) { me.scrub = true; if (G.time - (me.lastStroke || 0) >= 0.9 / stats().rate) stroke(); me.strokeT = 0; }
  else if (e.button === 2) poke();
});
window.addEventListener('mouseup', (e) => { if (e.button === 0) me.scrub = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; me.scrub = false; });
window.addEventListener('keydown', (e) => {
  AU.resume();
  if (G.mode !== 'play' || G.chatOpen) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (G.pauseOpen) { if (e.code === 'KeyB') { e.preventDefault(); closePause(); } return; }
  if (G.cerOpen) return;
  keys[e.code] = true;
  switch (e.code) {
    case 'Space': e.preventDefault(); if (me.ground) { me.vel.y = 7; me.ground = false; } break;
    case 'KeyF': throwRoll(); break;
    case 'KeyB': e.preventDefault(); openPause('up'); break;
    case 'KeyV': G.third = !G.third; break;
    case 'KeyG': if (me.wave <= 0) { me.wave = 1.2; AU.babble(null, 4, 300); NET.sendToHost({ t: 'fx', k: 'wave' }); } break;
    case 'KeyR': { const tv = aimToilet(); if (tv) { AU.flush(new THREE.Vector3(tv.d.x, 0.5, tv.d.z)); NET.sendToHost({ t: 'fx', k: 'flush', p: [tv.d.x, 0.5, tv.d.z] }); } break; }
    case 'Enter': case 'NumpadEnter': case 'KeyT': e.preventDefault(); openChat(); break;
    case 'Tab': e.preventDefault(); renderScoreboard(); $('#board').hidden = false; break;
    case 'Digit1': case 'Digit2': case 'Digit3': choosePerk(+e.code.slice(5) - 1); break;
    case 'KeyM': S.set.music = S.set.music > 0 ? 0 : 0.3; AU.setVol(); feed(S.set.music ? 'Музыка включена' : 'Музыка выключена'); break;
  }
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'Tab') $('#board').hidden = true;
});

// ============================================================ main menu
function ensureMyAvatar() {
  if (me.av) return;
  me.av = buildAvatar({ shirt: 0xe8eef8, pants: new THREE.Color(S.color).getHex(), skin: 0xf1c27d, glove: 0xffd21f, player: true });
  me.av.g.visible = false;
  scene.add(me.av.g);
}
function renderMenu() {
  const gi = goalInfo();
  $('#mGoal').textContent = gi.txt;
  $('#mGoalFill').style.width = (clamp(gi.f, 0, 1) * 100).toFixed(2) + '%';
  $('#mLvl').textContent = S.level;
  $('#mCoins').textContent = fmt(S.coins);
  $('#mFork').textContent = FORKS[S.fork].short;
  $('#inName').value = S.name;
  $('#swatches').innerHTML = COLORS.map((c) => `<button data-c="${c}" class="${S.color === c ? 'on' : ''}" style="background:${c}" aria-label="цвет ${c}"></button>`).join('');
  if (!NET.available()) { $('#bHost').disabled = true; $('#bJoin').disabled = true; setNetMsg('Онлайн в этом окне недоступен — играй одному или открой игру в обычном браузере', 'err'); }
}
$('#swatches').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { S.color = b.dataset.c; save(); renderMenu(); } });
$('#inName').addEventListener('change', () => { S.name = $('#inName').value.trim().slice(0, 16) || S.name; save(); });
$('#inCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
$('#inCode').addEventListener('keydown', (e) => { if (e.code === 'Enter') $('#bJoin').click(); });
function startPlay() {
  S.name = ($('#inName').value || '').trim().slice(0, 16) || S.name;
  save();
  G.mode = 'play';
  $('#menu').hidden = true;
  $('#hud').hidden = false;
  ensureMyAvatar();
  AU.resume();
  NET.sendToHost({ t: 'st', s: myState() });
  updateHud(true);
  lock();
}
async function joinRoom(code, msg) {
  if (!/^[A-Z0-9]{4}$/.test(code)) { msg('Код — это 4 буквы или цифры', 'err'); return false; }
  msg('Стучусь в сортир ' + code + '…');
  const oldServer = NET.server, oldMode = NET.mode;
  if (oldMode === 'host') NET.leave();
  try {
    await NET.join(code);
    NET.server = null;
    for (const id of [...G.others.keys()]) removeOther(id);
    NET.sendToHost({ t: 'hi', s: myState() });
    msg('Зашёл! Код ' + code, 'ok');
    return true;
  } catch (err) {
    msg(err.message, 'err');
    NET.server = oldServer;
    return false;
  }
}
$('#bSolo').addEventListener('click', () => { AU.resume(); startPlay(); });
$('#bHost').addEventListener('click', async () => {
  AU.resume();
  const b = $('#bHost');
  b.disabled = true; b.textContent = 'Открываю комнату…';
  try {
    const code = await NET.host();
    setNetMsg('Комната ' + code + ' открыта', 'ok');
    startPlay();
    banner('КОМНАТА ' + code, 'Скажи друзьям этот код. Он есть в меню B → Друзья', 'gold');
  } catch (err) { setNetMsg(err.message, 'err'); }
  b.disabled = false; b.textContent = 'Создать комнату с друзьями';
});
$('#bJoin').addEventListener('click', async () => {
  AU.resume();
  const code = $('#inCode').value.toUpperCase().trim();
  const b = $('#bJoin');
  b.disabled = true;
  const ok = await joinRoom(code, setNetMsg);
  b.disabled = false;
  if (ok) startPlay();
});
