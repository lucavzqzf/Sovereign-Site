(() => {
  'use strict';
  const CFG = window.AMONG_CONFIG;
  const $ = id => document.getElementById(id);
  const KEY = 'among_session';
  let registerMode = false;
  const ERR = { bad_login: 'Pseudo ou mot de passe incorrect.', locked: "Trop d'essais. Réessaie dans 5 minutes.", pseudo_taken: 'Ce pseudo est déjà pris.', bad_pseudo: 'Pseudo invalide.' };

  // ---------- Connexion Sovereign (même méthode que les échecs) ----------
  async function rpc(name, body) {
    const r = await fetch(CFG.supabaseUrl + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.anonKey },
      body: JSON.stringify(body)
    });
    return r.json();
  }
  function validToken(t) {
    const exp = parseInt(String(t || '').split('.')[0], 10);
    return exp > Date.now() / 1000 + 60;
  }
  function loadSession() {
    // Lancement depuis le launcher : #u=pseudo&t=token
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('u') && h.get('t')) {
      const s = { pseudo: h.get('u'), token: h.get('t') };
      history.replaceState(null, '', location.pathname + location.search);
      if (validToken(s.token)) { localStorage.setItem(KEY, JSON.stringify(s)); return s; }
    }
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && validToken(s.token)) return s;
    } catch (e) {}
    return null;
  }

  $('toggle').onclick = e => {
    e.preventDefault();
    registerMode = !registerMode;
    $('loginBtn').textContent = registerMode ? 'Créer le compte' : 'Se connecter';
    $('toggle').textContent = registerMode ? 'Déjà un compte ? Se connecter' : 'Pas de compte ? En créer un';
  };
  $('loginForm').onsubmit = async e => {
    e.preventDefault();
    $('msg').textContent = '';
    try {
      const pseudo = $('pseudo').value.trim();
      const r = await rpc(registerMode ? 'acct_register' : 'acct_login', { p_pseudo: pseudo, p_pass: $('pass').value });
      if (!r || !r.ok) { $('msg').textContent = ERR[r && r.error] || 'Erreur du serveur de comptes.'; return; }
      const s = { pseudo: r.pseudo, token: r.token };
      localStorage.setItem(KEY, JSON.stringify(s));
      start(s);
    } catch (err) { $('msg').textContent = 'Erreur réseau.'; }
  };
  $('logout').onclick = () => { localStorage.removeItem(KEY); location.reload(); };

  // ---------- Salle de classe 2D ----------
  const W = 1000, H = 625, SIZE = 28, SPEED = 230;   // vitesse en pixels par seconde
  const bg = new Image(); bg.src = 't%C3%A9l%C3%A9chargement.png?v=1';
  const M = window.LOBBY_MASK, maskBytes = Uint8Array.from(atob(M.data), c => c.charCodeAt(0));
  function walkable(x, y) {
    const i = Math.floor(x / M.cell), j = Math.floor(y / M.cell);
    if (i < 0 || j < 0 || i >= M.w || j >= M.h) return false;
    const n = j * M.w + i;
    return ((maskBytes[n >> 3] >> (7 - (n & 7))) & 1) === 1;
  }
  const me = { x: 500, y: 165, c: null };   // position = centre du personnage, c = couleur choisie
  const COLORS = ['#d92b2b', '#2b45d9', '#1f9d3a', '#f06ab8', '#f08a1c', '#f2e04a', '#3a4350', '#e6ecf5', '#7a3fc4', '#35e0d0'];
  const COMPUTER = { x: 850, y: 150 }, REACH = 130;   // ordinateur pour choisir sa couleur
  const nearComputer = () => Math.hypot(me.x - COMPUTER.x, me.y - COMPUTER.y) <= REACH;

  // ---------- Réseau (WebSocket) ----------
  const others = new Map();   // pseudo -> {x, y}
  let ws = null, retry = 0, netStatus = '', session = null, lastSent = '';
  function connect() {
    if (!CFG.wsUrl || !session) { netStatus = 'Mode solo (pas de serveur)'; return; }
    netStatus = retry ? 'Connexion au serveur… (il se réveille, jusqu\'à 1 min)' : 'Connexion…';
    ws = new WebSocket(CFG.wsUrl);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'auth', pseudo: session.pseudo, token: session.token }));
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'auth_ok') { retry = 0; netStatus = 'En ligne'; if (Number.isFinite(m.x) && Number.isFinite(m.y)) { me.x = m.x; me.y = m.y; } me.c = Number.isInteger(m.color) ? m.color : null; }
      else if (m.t === 'color_ok') { me.c = m.c; panelMsg = ''; closePanel(); }
      else if (m.t === 'color_fail') { panelMsg = m.error === 'taken' ? 'Cette couleur est déjà prise.' : 'Rapproche-toi de l\'ordinateur.'; renderPanel(); }
      else if (m.t === 'auth_fail') { localStorage.removeItem(KEY); netStatus = m.error; ws.onclose = null; setTimeout(() => location.reload(), 1500); }
      else if (m.t === 'replaced') { netStatus = 'Ce compte est ouvert ailleurs.'; ws.onclose = null; }
      else if (m.t === 'full') { netStatus = 'Le lobby est plein (10 joueurs).'; ws.onclose = null; }
      else if (m.t === 'state') {
        const present = new Set();
        m.players.forEach(p => {
          if (p.p === session.pseudo) return;
          present.add(p.p);
          const o = others.get(p.p);
          if (o) { o.tx = p.x; o.ty = p.y; o.c = p.c; } else others.set(p.p, { x: p.x, y: p.y, tx: p.x, ty: p.y, c: p.c });
        });
        [...others.keys()].forEach(k => { if (!present.has(k)) others.delete(k); });
        if (panel) renderPanel();
      }
    };
    ws.onclose = () => { others.clear(); retry++; netStatus = 'Reconnexion…'; setTimeout(connect, Math.min(1000 * retry, 5000)); };
    ws.onerror = () => {};
  }
  setInterval(() => {
    if (!ws || ws.readyState !== 1) return;
    const s = Math.round(me.x) + ',' + Math.round(me.y);
    if (s === lastSent) return;
    lastSent = s; ws.send(JSON.stringify({ t: 'move', x: me.x, y: me.y }));
  }, 33);
  const keys = {};
  addEventListener('keydown', e => { keys[e.code] = true; if (e.code.startsWith('Arrow')) e.preventDefault(); });
  addEventListener('keyup', e => { keys[e.code] = false; });

  // ---------- Ordinateur : choix de la couleur ----------
  let panel = null, panelMsg = '';
  function closePanel() { if (panel) { panel.remove(); panel = null; } }
  let panelSig = '';
  function renderPanel(force) {
    if (!panel) return;
    const taken = new Set(); others.forEach(o => { if (Number.isInteger(o.c)) taken.add(o.c); });
    const sig = [...taken].sort().join(',') + '|' + me.c + '|' + panelMsg;
    if (!force && sig === panelSig) return;   // ne reconstruit que si quelque chose change (sinon les clics sont perdus)
    panelSig = sig;
    panel.innerHTML = '';
    const box = document.createElement('div');
    box.style.cssText = 'background:#1b2130;border:2px solid #4a5a80;border-radius:10px;padding:18px 22px;color:#fff;font:15px system-ui;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.6)';
    const t = document.createElement('div'); t.textContent = 'Choisis ta couleur'; t.style.cssText = 'font-weight:bold;font-size:17px;margin-bottom:12px'; box.appendChild(t);
    const grid = document.createElement('div'); grid.style.cssText = 'display:grid;grid-template-columns:repeat(5,48px);gap:10px;justify-content:center';
    COLORS.forEach((col, i) => {
      const b = document.createElement('button'); const mine = me.c === i, used = taken.has(i);
      b.style.cssText = 'width:48px;height:48px;border-radius:8px;cursor:' + (used ? 'not-allowed' : 'pointer') + ';background:' + col + ';border:3px solid ' + (mine ? '#fff' : '#000') + ';opacity:' + (used ? 0.25 : 1);
      b.title = used ? 'Déjà prise' : (mine ? 'Ta couleur' : 'Choisir');
      if (!used) b.onclick = () => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'color', c: i })); };
      grid.appendChild(b);
    });
    box.appendChild(grid);
    const m = document.createElement('div'); m.textContent = panelMsg || 'Échap pour fermer'; m.style.cssText = 'margin-top:12px;font-size:13px;color:' + (panelMsg ? '#ff8c8c' : '#9aa6c0'); box.appendChild(m);
    panel.appendChild(box);
  }
  function openPanel() {
    if (panel) return;
    panel = document.createElement('div'); panel.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);z-index:50';
    panel.onclick = e => { if (e.target === panel) closePanel(); };
    document.body.appendChild(panel); panelMsg = ''; renderPanel(true);
  }
  addEventListener('keydown', e => {
    if (e.code === 'Escape') closePanel();
    else if (e.code === 'KeyE' && !e.repeat && session && nearComputer()) { panel ? closePanel() : openPanel(); }
  });

  function step(dt) {
    const k = 1 - Math.exp(-dt / 0.12); // lissage des autres joueurs (indépendant de la fréquence d'images)
    others.forEach(o => { o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; });
    let dx = 0, dy = 0;
    if (keys.KeyA || keys.ArrowLeft) dx -= 1;
    if (keys.KeyD || keys.ArrowRight) dx += 1;
    if (keys.KeyW || keys.ArrowUp) dy -= 1;
    if (keys.KeyS || keys.ArrowDown) dy += 1;
    if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
    if (panel) { dx = 0; dy = 0; if (!nearComputer()) closePanel(); }
    const nx = me.x + dx * SPEED * dt, ny = me.y + dy * SPEED * dt;
    if (walkable(nx, me.y)) me.x = nx;
    if (walkable(me.x, ny)) me.y = ny;
  }

  function drawPlayer(ctx, x, y, name, fill) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + SIZE / 2 - 2, SIZE / 2, 6, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = fill; ctx.fillRect(x - SIZE / 2, y - SIZE / 2, SIZE, SIZE);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(x - SIZE / 2, y - SIZE / 2, SIZE, SIZE);
    ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(name, x, y - SIZE / 2 - 6);
    ctx.fillStyle = '#fff'; ctx.fillText(name, x, y - SIZE / 2 - 6);
  }

  function draw(ctx, pseudo) {
    ctx.clearRect(0, 0, W, H);
    if (bg.complete && bg.naturalWidth) ctx.drawImage(bg, 0, 0, W, H);
    else { ctx.fillStyle = '#2b2f3a'; ctx.fillRect(0, 0, W, H); }
    others.forEach((o, name) => drawPlayer(ctx, o.x, o.y, name, COLORS[o.c] || '#9aa0ae'));
    drawPlayer(ctx, me.x, me.y, pseudo, COLORS[me.c] || '#9aa0ae');
    if (nearComputer() && !panel) {
      const txt = 'Appuie sur E : ordinateur (choisir ma couleur)'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(txt, W / 2, H - 20); ctx.fillStyle = '#ffe36b'; ctx.fillText(txt, W / 2, H - 20);
    }
    ctx.font = '13px system-ui'; ctx.textAlign = 'left'; ctx.lineWidth = 3;
    const label = netStatus + ' · ' + (others.size + 1) + ' joueur(s)';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(label, 20, 22); ctx.fillStyle = '#fff'; ctx.fillText(label, 20, 22);
  }

  let running = false;
  function start(s) {
    $('login').hidden = true; $('game').hidden = false;
    $('who').textContent = 'Connecté : ' + s.pseudo;
    session = s; connect();
    if (running) return; running = true;
    const ctx = $('cv').getContext('2d');
    let last = performance.now();
    (function loop(now) {
      now = now || performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)); last = now;
      step(dt); draw(ctx, s.pseudo); requestAnimationFrame(loop);
    })();
  }

  const s = loadSession();
  if (s) start(s);
})();
