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
  const W = 800, H = 500, SIZE = 24, SPEED = 3;
  const room = { x: 40, y: 40, w: 720, h: 420 };
  const computer = { x: 640, y: 60, w: 90, h: 50 };
  const desks = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++)
    desks.push({ x: 120 + c * 130, y: 190 + r * 80, w: 90, h: 36 });
  const solids = desks.concat([computer]);
  const me = { x: 400, y: 120 };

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
      if (m.t === 'auth_ok') { retry = 0; netStatus = 'En ligne'; }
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

  const hit = (x, y, b) => x < b.x + b.w && x + SIZE > b.x && y < b.y + b.h && y + SIZE > b.y;
  const free = (x, y) => x >= room.x && y >= room.y && x + SIZE <= room.x + room.w && y + SIZE <= room.y + room.h && !solids.some(b => hit(x, y, b));

  function step(dt) {
    const k = 1 - Math.exp(-dt / 0.12); // lissage des autres joueurs (indépendant de la fréquence d'images)
    others.forEach(o => { o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; });
    let dx = 0, dy = 0;
    if (keys.KeyA || keys.ArrowLeft) dx -= 1;
    if (keys.KeyD || keys.ArrowRight) dx += 1;
    if (keys.KeyW || keys.ArrowUp) dy -= 1;
    if (keys.KeyS || keys.ArrowDown) dy += 1;
    if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
    if (free(me.x + dx * SPEED, me.y)) me.x += dx * SPEED;
    if (free(me.x, me.y + dy * SPEED)) me.y += dy * SPEED;
  }

  function draw(ctx, pseudo) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#2b2f3a'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#c9b99a'; ctx.fillRect(room.x, room.y, room.w, room.h);
    ctx.strokeStyle = '#6b5d45'; ctx.lineWidth = 6; ctx.strokeRect(room.x, room.y, room.w, room.h);
    ctx.fillStyle = '#2f5d3a'; ctx.fillRect(160, 46, 300, 24); // tableau
    ctx.fillStyle = '#8b6b3e';
    desks.forEach(d => ctx.fillRect(d.x, d.y, d.w, d.h));
    ctx.fillStyle = '#3a3f4b'; ctx.fillRect(computer.x, computer.y, computer.w, computer.h);
    ctx.fillStyle = '#5ec8ff'; ctx.fillRect(computer.x + 8, computer.y + 6, computer.w - 16, computer.h - 20);
    ctx.fillStyle = '#fff'; ctx.font = '12px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('Ordinateur', computer.x + computer.w / 2, computer.y + computer.h + 14);
    others.forEach((o, name) => {
      ctx.fillStyle = '#9aa0ae'; ctx.fillRect(o.x, o.y, SIZE, SIZE);
      ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(o.x, o.y, SIZE, SIZE);
      ctx.fillStyle = '#000'; ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(name, o.x + SIZE / 2, o.y - 6);
    });
    ctx.fillStyle = '#e0e0e0'; ctx.fillRect(me.x, me.y, SIZE, SIZE); // couleur choisie à l'étape 4
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(me.x, me.y, SIZE, SIZE);
    ctx.fillStyle = '#000'; ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(pseudo, me.x + SIZE / 2, me.y - 6);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(netStatus + ' · ' + (others.size + 1) + ' joueur(s)', 50, 28);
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
