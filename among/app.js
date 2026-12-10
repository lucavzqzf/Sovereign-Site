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
  const me = { x: 500, y: 165 };   // position = centre du personnage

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
      if (m.t === 'auth_ok') { retry = 0; netStatus = 'En ligne'; if (Number.isFinite(m.x) && Number.isFinite(m.y)) { me.x = m.x; me.y = m.y; } }
      else if (m.t === 'auth_fail') { localStorage.removeItem(KEY); netStatus = m.error; ws.onclose = null; setTimeout(() => location.reload(), 1500); }
      else if (m.t === 'replaced') { netStatus = 'Ce compte est ouvert ailleurs.'; ws.onclose = null; }
      else if (m.t === 'full') { netStatus = 'Le lobby est plein (10 joueurs).'; ws.onclose = null; }
      else if (m.t === 'state') {
        const present = new Set();
        m.players.forEach(p => {
          if (p.p === session.pseudo) return;
          present.add(p.p);
          const o = others.get(p.p);
          if (o) { o.tx = p.x; o.ty = p.y; } else others.set(p.p, { x: p.x, y: p.y, tx: p.x, ty: p.y });
        });
        [...others.keys()].forEach(k => { if (!present.has(k)) others.delete(k); });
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

  function step(dt) {
    const k = 1 - Math.exp(-dt / 0.12); // lissage des autres joueurs (indépendant de la fréquence d'images)
    others.forEach(o => { o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; });
    let dx = 0, dy = 0;
    if (keys.KeyA || keys.ArrowLeft) dx -= 1;
    if (keys.KeyD || keys.ArrowRight) dx += 1;
    if (keys.KeyW || keys.ArrowUp) dy -= 1;
    if (keys.KeyS || keys.ArrowDown) dy += 1;
    if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
    const nx = me.x + dx * SPEED * dt, ny = me.y + dy * SPEED * dt;
    if (walkable(nx, me.y)) me.x = nx;
    if (walkable(me.x, ny)) me.y = ny;
  }

  function drawPlayer(ctx, x, y, name, fill) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + SIZE / 2 - 2, SIZE / 2, 6, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = fill; ctx.fillRect(x - SIZE / 2, y - SIZE / 2, SIZE, SIZE); // la couleur sera choisie à l'étape 4
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(x - SIZE / 2, y - SIZE / 2, SIZE, SIZE);
    ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(name, x, y - SIZE / 2 - 6);
    ctx.fillStyle = '#fff'; ctx.fillText(name, x, y - SIZE / 2 - 6);
  }

  function draw(ctx, pseudo) {
    ctx.clearRect(0, 0, W, H);
    if (bg.complete && bg.naturalWidth) ctx.drawImage(bg, 0, 0, W, H);
    else { ctx.fillStyle = '#2b2f3a'; ctx.fillRect(0, 0, W, H); }
    others.forEach((o, name) => drawPlayer(ctx, o.x, o.y, name, '#9aa0ae'));
    drawPlayer(ctx, me.x, me.y, pseudo, '#e0e0e0');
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
