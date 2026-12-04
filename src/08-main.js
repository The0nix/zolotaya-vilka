
// ============================================================ boot & main loop
renderer.autoClear = false;
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  G.time += dt;
  if (G.mode === 'play') S.st.time += dt;
  if (NET.server) NET.server.update(dt);
  clientUpdate(dt);
  updateHud(false);
  renderer.clear();
  renderer.render(scene, camera);
  if (G.mode === 'play' && !G.third) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
}
// keep the world ticking for guests while the host tab is in the background
// (a worker drives it: page timers in hidden tabs get throttled to 1/s, worker timers don't)
let bgLast = performance.now();
function bgTick() {
  const now = performance.now();
  if (document.hidden && NET.server && NET.mode === 'host') {
    const dt = Math.min(1, (now - bgLast) / 1000);
    G.time += dt;
    NET.server.update(dt);
  }
  bgLast = now;
}
let bgFallback = null;
const useFallback = () => { if (!bgFallback) bgFallback = setInterval(bgTick, 250); };
try {
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),80)'], { type: 'text/javascript' })));
  w.onmessage = bgTick;
  w.onerror = useFallback;
} catch (e) { useFallback(); }
setInterval(() => { if (saveDirty) save(); }, 5000);
window.addEventListener('beforeunload', () => save());

function boot() {
  const startLoc = LOCS[S.loc] && S.level >= LOCS[S.loc].lvl ? S.loc : 0;
  startLocal(startLoc);
  renderMenu();
  const h = (location.hash || '').replace('#', '').toUpperCase();
  if (/^[A-Z0-9]{4}$/.test(h)) { $('#inCode').value = h; setNetMsg('Код друга подставлен — жми «Войти»', 'ok'); }
  $('#load').hidden = true;
  $('#menu').hidden = false;
  requestAnimationFrame(frame);
}
window.__vilka = { get S() { return S; }, G, NET, me, tick(dt) { G.time += dt; if (NET.server) NET.server.update(dt); clientUpdate(dt); updateHud(false); } };
boot();
