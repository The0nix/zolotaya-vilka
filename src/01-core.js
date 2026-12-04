import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ============================================================ utils
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const TAU = Math.PI * 2;
function rng32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function fmt(n) {
  n = Math.floor(n || 0);
  if (Math.abs(n) < 1e6) return n.toLocaleString('ru-RU');
  const units = [[1e18, 'квнт'], [1e15, 'квдр'], [1e12, 'трлн'], [1e9, 'млрд'], [1e6, 'млн']];
  for (const [v, u] of units) if (Math.abs(n) >= v) { const x = n / v; return x.toFixed(x < 10 ? 2 : x < 100 ? 1 : 0).replace('.', ',') + ' ' + u; }
}
const fmt1 = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
function plural(n, a, b, c) { n = Math.abs(n) % 100; const n1 = n % 10; if (n > 10 && n < 20) return c; if (n1 > 1 && n1 < 5) return b; if (n1 === 1) return a; return c; }

// ============================================================ game data
const GOLD_GOAL = 10000;
const GOLD_IDX = 7;
const FORKS = [
  { id: 'plastic', name: 'Пластиковая вилка', short: 'Пластик', desc: 'Из шаурмичной. Гнётся, но не сдаётся.', power: 1, cost: 0, req: 0, prongs: 4, color: 0xf4f4f4, handle: 0xf4f4f4, metal: 0, len: 1 },
  { id: 'alu', name: 'Алюминиевая вилка', short: 'Алюминий', desc: 'Из советской столовой. Пахнет котлетой.', power: 2.5, cost: 150, req: 25, prongs: 4, color: 0xaab4bf, handle: 0xaab4bf, metal: 0.55, len: 1 },
  { id: 'steel', name: 'Вилка «Нержавейка»', short: 'Нержавейка', desc: 'Блестит, как унитаз после тебя.', power: 6, cost: 1200, req: 100, prongs: 4, color: 0xe3e9f0, handle: 0x2b313b, metal: 0.95, len: 1.05 },
  { id: 'fondue', name: 'Вилка для фондю', short: 'Фондю', desc: 'Длинная, тонкая, аристократичная.', power: 15, cost: 9000, req: 300, prongs: 2, color: 0xe6ecf2, handle: 0xff2e88, metal: 0.9, len: 1.4 },
  { id: 'pitch', name: 'Колхозные вилы', short: 'Вилы', desc: 'Сено подождёт. Тут дела поважнее.', power: 40, cost: 60000, req: 1000, prongs: 3, color: 0x8a929c, handle: 0x9b6a3c, metal: 0.7, len: 1.9 },
  { id: 'trident', name: 'Трезубец Посейдона', short: 'Трезубец', desc: 'Повелевает всеми водами. Даже этими.', power: 110, cost: 400000, req: 2500, prongs: 3, color: 0x2fd3ff, handle: 0x1a3a8a, metal: 0.9, len: 1.6, barbs: true },
  { id: 'swiss', name: 'Швейцарская вилка-мультитул', short: 'Швейцарская', desc: '14 функций. Используется одна.', power: 300, cost: 2500000, req: 5000, prongs: 4, color: 0xe3e9f0, handle: 0xd81e2c, metal: 0.95, len: 1.1 },
  { id: 'gold', name: 'ЗОЛОТАЯ ВИЛКА', short: 'ЗОЛОТАЯ', desc: 'Выдаётся за 10 000 унитазов. Чистит на 0,005% быстрее.', power: 300 * 1.00005, cost: 0, req: GOLD_GOAL, prongs: 4, color: 0xffc928, handle: 0xffb300, metal: 1, len: 1.1, golden: true, award: true },
];

const UPG = [
  { id: 'sharp', name: 'Заточка зубцов', desc: 'Урон за один тычок', base: 15, k: 1.28, max: 60, val: (L) => 1 + 0.3 * L, show: (v) => '×' + fmt1(v) },
  { id: 'wrist', name: 'Кистевой тренажёр', desc: 'Тычков в секунду', base: 25, k: 1.42, max: 26, val: (L) => 4 + 0.6 * L, show: (v) => fmt1(v) + '/с' },
  { id: 'crit', name: 'Удача сантехника', desc: 'Шанс крита (урон ×3)', base: 80, k: 1.5, max: 15, val: (L) => 0.03 + 0.03 * L, show: (v) => Math.round(v * 100) + '%' },
  { id: 'prong', name: 'Лишний зубец', desc: 'Урон по соседним пятнам', base: 120, k: 1.55, max: 10, val: (L) => 0.12 * L, show: (v) => Math.round(v * 100) + '%' },
  { id: 'reach', name: 'Длинная рука', desc: 'Дальность тычка', base: 40, k: 1.6, max: 10, val: (L) => 2.1 + 0.15 * L, show: (v) => fmt1(v) + ' м' },
  { id: 'shoes', name: 'Кроссовки «Абибас»', desc: 'Скорость бега', base: 30, k: 1.5, max: 10, val: (L) => 4.4 + 0.35 * L, show: (v) => fmt1(v) + ' м/с' },
  { id: 'nose', name: 'Прищепка на нос', desc: 'Защита от вони', base: 50, k: 1.45, max: 9, val: (L) => 0.1 * L, show: (v) => Math.round(v * 100) + '%' },
  { id: 'tips', name: 'Чаевые', desc: 'Монет за унитаз', base: 100, k: 1.33, max: 60, val: (L) => 1 + 0.15 * L, show: (v) => '×' + v.toFixed(2).replace('.', ',') },
  { id: 'bot', name: 'Вилкобот', desc: 'Робот-пылесос с вилкой. Чистит сам и засчитывает унитазы тебе', base: 300, k: 2.3, max: 10, val: (L) => L, show: (v) => v + ' шт.' },
  { id: 'botfw', name: 'Прошивка вилкобота', desc: 'Урон вилкоботов', base: 400, k: 1.45, max: 40, val: (L) => 1 + 0.5 * L, show: (v) => '×' + fmt1(v), needs: 'bot' },
  { id: 'botspd', name: 'Турбо-колёса', desc: 'Скорость вилкоботов', base: 250, k: 1.6, max: 8, val: (L) => 1.5 + 0.3 * L, show: (v) => fmt1(v) + ' м/с', needs: 'bot' },
];

const PERKS = [
  { id: 'double', name: 'Двойной тычок', desc: '+8% шанс ударить дважды', max: 5 },
  { id: 'wrist', name: 'Крепкое запястье', desc: '+8% к скорости тычков', max: 5 },
  { id: 'reson', name: 'Фаянсовый резонанс', desc: 'Чистый унитаз бьёт ближайший грязный на 15%', max: 5 },
  { id: 'slip', name: 'Скользкий тип', desc: 'Не поскальзываешься в лужах', max: 1 },
  { id: 'nose', name: 'Сантехнический нюх', desc: 'Грязные унитазы видно сквозь стены', max: 1 },
  { id: 'combo', name: 'Комбо-маньяк', desc: '+1,5 с к окну комбо', max: 5 },
  { id: 'goldfind', name: 'Золотоискатель', desc: '+50% шанс золотой какашки', max: 5 },
  { id: 'splash', name: 'Брызги удачи', desc: 'Крит задевает все пятна вокруг', max: 1 },
  { id: 'cheap', name: 'Халявщик', desc: '−6% к ценам в магазине', max: 5 },
  { id: 'team', name: 'Командный дух', desc: '+10% монет за каждого друга в комнате', max: 5 },
  { id: 'throw', name: 'Мощный бросок', desc: 'Рулон чистит пятна и толкает сильнее', max: 3 },
  { id: 'bots', name: 'Любимчики', desc: '+20% урона вилкоботов', max: 5 },
  { id: 'adren', name: 'Адреналин', desc: '+15% скорости на 3 с после унитаза', max: 3 },
  { id: 'xp', name: 'Зубрила', desc: '+10% опыта', max: 5 },
  { id: 'stomach', name: 'Железный желудок', desc: '+20% защиты от вони', max: 3 },
  { id: 'magnet', name: 'Скупердяй', desc: '+8% монет', max: 5 },
];

const LOCS = [
  { id: 'school', name: 'Школьный туалет №13', lvl: 1, tier: 1, side: 4, back: 0, kind: 'classic', floor: ['#1f8f78', '#dff7f1'], wall: '#5fd0b6', wallB: '#e8fbf6', ceil: '#bfe2da', fog: 0x9fd8cb, porc: 0xf3f8ff, seat: 0x1d1f24, part: 0x2a7fd4, graffiti: ['ВИЛКА — СИЛА', 'здесь был Вася', '11«Б» лохи', 'НЕ БРОСАЙТЕ ВИЛКИ В УНИТАЗ'] },
  { id: 'station', name: 'Вокзал «Курский»', lvl: 4, tier: 2, side: 5, back: 2, kind: 'squat', floor: ['#4b5566', '#7d889b'], wall: '#8f7fd6', wallB: '#d8d2ff', ceil: '#9b98b8', fog: 0x8f8ab0, porc: 0xe8eef5, seat: 0x333333, part: 0x4b3f9e, graffiti: ['ВХОД 30 РУБ', 'ЦОЙ ЖИВ', 'поезд ушёл', 'ВИЛКИ НЕ ВЫДАЁМ'] },
  { id: 'cafe', name: 'Кафе «У Ашота», трасса М4', lvl: 9, tier: 3, side: 5, back: 3, kind: 'classic', floor: ['#c8202f', '#f6f6f6'], wall: '#ffd23f', wallB: '#fff3b0', ceil: '#e9d79a', fog: 0xd8c27a, porc: 0xf3f8ff, seat: 0xc8202f, part: 0x1f6fd1, graffiti: ['ШАУРМА 24/7', 'Ашот, верни сдачу', 'тут был дальнобой', 'МОЙТЕ РУКИ'] },
  { id: 'fest', name: 'Фестиваль «Пиво-Рок»', lvl: 15, tier: 4, side: 6, back: 4, kind: 'bio', outdoor: true, floor: ['#3a9a3c', '#46ab47'], wall: '#79c8ff', wallB: '#79c8ff', ceil: '#79c8ff', fog: 0x9fdcff, porc: 0xdde7f2, seat: 0x222222, part: 0x1e6be0, graffiti: [] },
  { id: 'club', name: 'Клуб «Неон»', lvl: 22, tier: 5, side: 6, back: 4, kind: 'classic', dark: true, floor: ['#140a2a', '#24124a'], wall: '#1d0f3d', wallB: '#2c1760', ceil: '#0c0620', fog: 0x150a33, porc: 0x15151c, seat: 0xff2e88, part: 0x2fd3ff, graffiti: ['DJ ВИЛКА', 'feat. Унитаз', 'NO FORKS ON DANCEFLOOR'] },
  { id: 'space', name: 'Станция «Мир-2»', lvl: 30, tier: 6, side: 6, back: 4, kind: 'space', floor: ['#c7d1de', '#a9b5c7'], wall: '#dfe7f1', wallB: '#f5f8fc', ceil: '#cfd8e4', fog: 0xbfcbe0, porc: 0xd9e1ea, seat: 0xff6a00, part: 0x5a6a85, graffiti: ['НЕ СМЫВАТЬ В НЕВЕСОМОСТИ', 'Гагарин был здесь'] },
  { id: 'palace', name: 'Дворец олигарха', lvl: 40, tier: 7, side: 7, back: 4, kind: 'gold', floor: ['#0f3d2e', '#f1f1f1'], wall: '#7b1235', wallB: '#a31d4a', ceil: '#3b0a1c', fog: 0x4a0f24, porc: 0xffc928, seat: 0xffffff, part: 0x3b0a1c, graffiti: ['Собственность Вован Вованыча'] },
];

const HATS = [
  { id: 'none', name: 'Без шапки', req: 'Всегда с тобой', ok: () => true },
  { id: 'roll', name: 'Рулон-шапка', req: '10 унитазов', ok: (s) => s.toilets >= 10 },
  { id: 'plunger', name: 'Вантуз', req: '100 унитазов', ok: (s) => s.toilets >= 100 },
  { id: 'cap', name: 'Кепка сантехника', req: '10 уровень', ok: (s) => s.level >= 10 },
  { id: 'bucket', name: 'Ведро', req: 'Толкнуть 50 посетителей', ok: (s) => s.st.pokes >= 50 },
  { id: 'party', name: 'Колпак', req: 'Комбо ×25', ok: (s) => s.st.maxCombo >= 25 },
  { id: 'duck', name: 'Резиновая уточка', req: 'Победить Засор века', ok: (s) => s.st.boss >= 1 },
  { id: 'crown', name: 'Фаянсовая корона', req: '1 000 унитазов', ok: (s) => s.toilets >= 1000 },
  { id: 'halo', name: 'Золотой нимб', req: 'Получить золотую вилку', ok: (s) => s.forks.includes(GOLD_IDX) },
];

const ACH = [
  { id: 'first', name: 'Первая грязь', desc: 'Почистить первый унитаз', ok: (s) => s.toilets >= 1, coins: 20 },
  { id: 't100', name: 'Сотка', desc: '100 унитазов', ok: (s) => s.toilets >= 100, coins: 500 },
  { id: 't1000', name: 'Тысячник', desc: '1 000 унитазов', ok: (s) => s.toilets >= 1000, coins: 50000 },
  { id: 't5000', name: 'Полпути до золота', desc: '5 000 унитазов', ok: (s) => s.toilets >= 5000, coins: 1e6 },
  { id: 'golden', name: 'Джва года ждал', desc: 'Получить золотую вилку', ok: (s) => s.forks.includes(GOLD_IDX), coins: 0 },
  { id: 'combo10', name: 'Фаянсовый берсерк', desc: 'Комбо ×10', ok: (s) => s.st.maxCombo >= 10, coins: 300 },
  { id: 'combo25', name: 'Ниндзя-сантехник', desc: 'Комбо ×25', ok: (s) => s.st.maxCombo >= 25, coins: 5000 },
  { id: 'poke', name: 'Не мешай работать', desc: 'Толкнуть 50 посетителей', ok: (s) => s.st.pokes >= 50, coins: 400 },
  { id: 'tp', name: 'Бумажный снайпер', desc: 'Попасть рулоном 25 раз', ok: (s) => s.st.tp >= 25, coins: 400 },
  { id: 'boss', name: 'Засор века побеждён', desc: 'Победить босса', ok: (s) => s.st.boss >= 1, coins: 2000 },
  { id: 'coop', name: 'Командная работа', desc: '50 унитазов вместе с друзьями', ok: (s) => s.st.coop >= 50, coins: 3000 },
  { id: 'goldpoo', name: 'Золотоискатель', desc: 'Найти золотую какашку', ok: (s) => s.st.gold >= 1, coins: 200 },
  { id: 'lvl10', name: 'Вилкоман', desc: '10 уровень', ok: (s) => s.level >= 10, coins: 1000 },
  { id: 'bots5', name: 'Армия вилкоботов', desc: '5 вилкоботов', ok: (s) => (s.up.bot || 0) >= 5, coins: 20000 },
  { id: 'palace', name: 'К олигарху', desc: 'Открыть Дворец олигарха', ok: (s) => s.level >= 40, coins: 1e5 },
];

const TITLES = [[1, 'Стажёр-вилочник'], [5, 'Младший тыкальщик'], [10, 'Вилкоман'], [15, 'Гроза фаянса'], [20, 'Мастер сортира'], [25, 'Санитарный самурай'], [30, 'Повелитель стульчаков'], [40, 'Вилочный магистр'], [50, 'Архисантехник'], [60, 'Легенда канализации'], [75, 'Бог фаянса'], [100, 'Тот, кто ждал джва года']];
const titleFor = (L) => { let t = TITLES[0][1]; for (const [l, n] of TITLES) if (L >= l) t = n; return t; };

const NPC_NAMES = ['Толик после шаурмы', 'Студент Миша', 'Дальнобойщик Валера', 'Бабушка Зина', 'Турист из Бали', 'Офисный Игорь', 'Сосед Петрович', 'Блогер Ксюша', 'Охранник Гена', 'Ашот', 'Курьер Самокатыч', 'Программист Олег', 'Таксист Рустам', 'Фитоняшка Лена', 'Пенсионер Борис', 'Школьник Тимоха', 'Рэпер МС Сток', 'Конкурент-сантехник', 'Тамада Эдуард', 'Мужик с пивом', 'Девушка с кофе', 'Сомелье Аркадий'];
const SAY_IN = ['Мне СРОЧНО!', 'Ох, шаурма…', 'Где тут свободно?', 'Не смотри на меня!', 'Зачем тебе вилка?!', 'Я на минутку', 'Это всё борщ', 'Тут есть бумага?', 'Кто здесь?!', 'Опять очередь…', 'Я ненадолго, честно', 'Пустите, я после чебурека'];
const SAY_OUT = ['Фух…', 'Простите…', 'Сами уберёте?', 'Удачи с вилкой', 'Это не я', 'Смывать не буду', 'Красота!', 'Ну, бывает', 'Там это… сами увидите'];
const SAY_POKE = ['Ай!', 'Э, ты чё?!', 'Полиция!', 'Вилкой не тычь!', 'Да я ж сижу!', 'Я на тебя жалобу напишу', 'Больно же!'];

// stain kinds: hp multiplier, colors, size range
const STAIN = {
  poo: { hp: 1, col: 0x5a3418, s: [0.05, 0.075], name: 'Какашка' },
  turd: { hp: 2, col: 0x4e2c12, s: [0.07, 0.08], name: 'Кое-что в воде' },
  pee: { hp: 0.6, col: 0xe8bd00, s: [0.09, 0.16], name: 'Лужица', flat: true },
  slime: { hp: 1.4, col: 0x63d12a, s: [0.05, 0.08], name: 'Шаурма-слизь', glow: 0x1c4d00 },
  gum: { hp: 2.5, col: 0xff5fa2, s: [0.03, 0.045], name: 'Жвачка' },
  mold: { hp: 1.8, col: 0x2b3a1f, s: [0.055, 0.075], name: 'Плесень' },
  gold: { hp: 3, col: 0xffc928, s: [0.07, 0.08], name: 'ЗОЛОТАЯ КАКАШКА', glow: 0x7a4c00, metal: true },
};

// ============================================================ save
const SAVE_KEY = 'zolotaya-vilka-v1';
const COLORS = ['#ff2e88', '#19c3a6', '#ffc928', '#3d7bff', '#ff6a2b', '#9b5cff', '#7cff4f', '#f4f8ff', '#ff4d5e', '#2fd3ff'];
function defaultSave() {
  return {
    v: 1, name: 'Вилкоман' + randi(10, 99), color: pick(COLORS), coins: 0, total: 0, toilets: 0, xp: 0, level: 1,
    up: {}, perks: {}, forks: [0], fork: 0, hat: 'none', ach: {}, loc: 0, perkPending: 0,
    st: { pokes: 0, tp: 0, boss: 0, coop: 0, maxCombo: 0, gold: 0, time: 0, stains: 0 },
    set: { sens: 1, fov: 78, sfx: 0.8, music: 0.3 },
  };
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const d = JSON.parse(raw), def = defaultSave();
      return Object.assign(def, d, { st: Object.assign(def.st, d.st || {}), set: Object.assign(def.set, d.set || {}) });
    }
  } catch (e) { /* private mode */ }
  return defaultSave();
}
let S = loadSave();
let saveDirty = false;
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } saveDirty = false; }

// ============================================================ derived stats
const UL = (id) => S.up[id] || 0;
const PL = (id) => S.perks[id] || 0;
const upDef = (id) => UPG.find((u) => u.id === id);
const upVal = (id) => upDef(id).val(UL(id));
function stats() {
  const f = FORKS[S.fork];
  return {
    power: f.power * upVal('sharp'),
    rate: upVal('wrist') * (1 + 0.08 * PL('wrist')),
    crit: upVal('crit'), critMult: 3,
    splash: upVal('prong'),
    reach: upVal('reach') + (f.len - 1) * 0.7,
    speed: upVal('shoes'),
    stinkRes: Math.min(0.95, upVal('nose') + 0.2 * PL('stomach')),
    coinMult: upVal('tips') * (1 + 0.08 * PL('magnet')),
    xpMult: 1 + 0.1 * PL('xp'),
    bots: UL('bot'),
    botDps: f.power * 1.6 * upVal('botfw') * (1 + 0.2 * PL('bots')),
    botSpeed: upVal('botspd'),
    double: 0.08 * PL('double'),
    comboWin: 5 + 1.5 * PL('combo'),
    goldMult: 1 + 0.5 * PL('goldfind'),
    discount: Math.max(0.5, 1 - 0.06 * PL('cheap')),
  };
}
function myDps() { const s = stats(); return s.power * s.rate * (1 + s.crit * 2) * (1 + s.double) + s.bots * s.botDps; }
const upCost = (u) => Math.ceil(u.base * Math.pow(u.k, UL(u.id)) * stats().discount);
const forkCost = (i) => Math.ceil(FORKS[i].cost * stats().discount);
const xpNeed = (L) => Math.floor(30 * Math.pow(L, 2.1));
const coinPerStain = (tier) => 2 * Math.pow(3.6, tier - 1);
const xpPerStain = (tier) => 6 * Math.pow(2.8, tier - 1);
const stainHp = (tier) => 4 * Math.pow(3.2, tier - 1);
