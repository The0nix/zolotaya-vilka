
// ============================================================ networking (PeerJS / WebRTC, host-authoritative)
const PEER_PREFIX = 'zolotaya-vilka-v1-';
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const netHint = () => { let framed = true; try { framed = window.self !== window.top; } catch (e) { /* cross-origin parent */ } return framed ? '. Если игра открыта во встроенном окне (например, в Claude), онлайн там заблокирован: открой index.html прямо в браузере' : ''; };
const genCode = () => Array.from({ length: 4 }, () => CODE_ABC[randi(0, CODE_ABC.length - 1)]).join('');
const NET = {
  mode: 'offline', peer: null, conns: new Map(), conn: null, code: '', server: null,
  available() { return typeof window.Peer === 'function' && typeof window.RTCPeerConnection === 'function'; },
  sendToHost(m) {
    if (this.mode === 'client') { if (this.conn && this.conn.open) { try { this.conn.send(m); } catch (e) { /* dropped */ } } }
    else if (this.server) this.server.handle(G.myId, m);
  },
  broadcast(m) {
    if (this.mode === 'host') for (const c of this.conns.values()) if (c.open) { try { c.send(m); } catch (e) { /* dropped */ } }
    clientHandle(m);
  },
  sendTo(id, m) {
    if (id === G.myId) return clientHandle(m);
    const c = this.conns.get(id);
    if (c && c.open) { try { c.send(m); } catch (e) { /* dropped */ } }
  },
  host() {
    return new Promise((res, rej) => {
      if (!this.available()) return rej(new Error('Онлайн недоступен в этом окне браузера' + netHint()));
      const attempt = (n) => {
        const code = genCode();
        const peer = new Peer(PEER_PREFIX + code, { debug: 0 });
        let done = false;
        const to = setTimeout(() => { if (!done) { done = true; peer.destroy(); rej(new Error('Сервер связи не отвечает' + netHint())); } }, 12000);
        peer.on('open', () => {
          if (done) return;
          done = true; clearTimeout(to);
          this.peer = peer; this.mode = 'host'; this.code = code;
          res(code);
        });
        peer.on('error', (e) => {
          if (!done) {
            done = true; clearTimeout(to); peer.destroy();
            if (e.type === 'unavailable-id' && n < 4) return attempt(n + 1);
            return rej(new Error('Не удалось открыть комнату (' + e.type + ')' + netHint()));
          }
          console.warn('peer', e.type);
        });
        peer.on('connection', (conn) => this.onConn(conn));
        peer.on('disconnected', () => { if (this.peer === peer && !peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch (e) { /* ignore */ } }, 1500); });
      };
      attempt(0);
    });
  },
  onConn(conn) {
    conn.on('open', () => {
      if (this.conns.size >= 7) { try { conn.send({ t: 'full' }); } catch (e) { /* ignore */ } setTimeout(() => conn.close(), 400); return; }
      this.conns.set(conn.peer, conn);
    });
    conn.on('data', (m) => { if (m && typeof m === 'object' && this.server && this.conns.has(conn.peer)) this.server.handle(conn.peer, m); });
    conn.on('close', () => { this.conns.delete(conn.peer); if (this.server) this.server.removePlayer(conn.peer); });
    conn.on('error', () => {});
  },
  join(code) {
    return new Promise((res, rej) => {
      if (!this.available()) return rej(new Error('Онлайн недоступен в этом окне браузера' + netHint()));
      const peer = new Peer({ debug: 0 });
      let done = false;
      const fail = (msg) => { if (done) return; done = true; clearTimeout(to); try { peer.destroy(); } catch (e) { /* ignore */ } rej(new Error(msg)); };
      const to = setTimeout(() => fail('Комната не ответила. Проверь код' + netHint()), 15000);
      peer.on('open', () => {
        const conn = peer.connect(PEER_PREFIX + code, { reliable: true, serialization: 'json' });
        conn.on('open', () => {
          if (done) return;
          done = true; clearTimeout(to);
          this.peer = peer; this.conn = conn; this.mode = 'client'; this.code = code;
          res();
        });
        conn.on('data', (m) => { if (m && typeof m === 'object' && this.conn === conn) clientHandle(m); });
        conn.on('close', () => { if (this.conn === conn) onHostLost('Хост закрыл комнату'); });
        conn.on('error', () => {});
      });
      peer.on('error', (e) => {
        if (!done) fail(e.type === 'peer-unavailable' ? 'Комната ' + code + ' не найдена' : 'Ошибка сети (' + e.type + ')' + netHint());
      });
    });
  },
  leave() {
    const p = this.peer;
    this.peer = null; this.conn = null; this.conns.clear(); this.mode = 'offline'; this.code = '';
    if (p) { try { p.destroy(); } catch (e) { /* ignore */ } }
  },
};
