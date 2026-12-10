(() => {
  'use strict';
  const CFG = window.AMONG_CONFIG;
  const $ = id => document.getElementById(id);
  const KEY = 'among_session';
  let registerMode = false;
  const ERR = { bad_login: 'Pseudo ou mot de passe incorrect.', locked: "Trop d'essais. Réessaie dans 5 minutes.", pseudo_taken: 'Ce pseudo est déjà pris.', bad_pseudo: 'Pseudo invalide.' };
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };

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
  let SIZE = 28, SPEED = 230, ZOOM = 1;
  const W = 1000, H = 625, WORLD_W = 1677, WORLD_H = 938;   // vitesse en pixels par seconde
  const bg = new Image(); bg.src = 't%C3%A9l%C3%A9chargement.png?v=1';
  const M = window.LOBBY_MASK, maskBytes = Uint8Array.from(atob(M.data), c => c.charCodeAt(0));
  const MM = window.MAP_MASK, mapCells = new Uint8Array(MM.w * MM.h);
  { let p = 0, on = 0; for (const r of MM.runs.split(',')) { const n = +r; if (on) mapCells.fill(1, p, p + n); p += n; on ^= 1; } }
  const mapImg = new Image(); mapImg.src = 'carte.png?v=2';
  function mapWalkable(x, y) {
    const i = Math.floor(x / MM.cell), j = Math.floor(y / MM.cell);
    if (i < 0 || j < 0 || i >= MM.w || j >= MM.h) return false;
    return mapCells[j * MM.w + i] === 1;
  }
  function walkable(x, y) {
    if (phase === 'playing') return mapWalkable(x, y);
    const i = Math.floor(x / M.cell), j = Math.floor(y / M.cell);
    if (i < 0 || j < 0 || i >= M.w || j >= M.h) return false;
    const n = j * M.w + i;
    return ((maskBytes[n >> 3] >> (7 - (n & 7))) & 1) === 1;
  }
  const me = { x: 500, y: 165, c: null, f: 1, mv: false };   // position = centre du personnage, c = couleur choisie
  const COLORS = ['#d92b2b', '#2b45d9', '#1f9d3a', '#f06ab8', '#f08a1c', '#f2e04a', '#3a4350', '#e6ecf5', '#7a3fc4', '#35e0d0'];
  const COMPUTER = { x: 850, y: 150 }, REACH = 130;   // ordinateur pour choisir sa couleur
  const nearComputer = () => phase !== 'playing' && Math.hypot(me.x - COMPUTER.x, me.y - COMPUTER.y) <= REACH;

  // ---------- État de la partie ----------
  let screen = 'menu';                       // 'menu' (liste des parties) ou 'room' (dans une partie)
  let roomName = '', host = '', phase = 'lobby', impostors = 1, roomCount = 1, role = null, mates = [], barMsg = '';
  const peek = () => !!keys.KeyR;               // le rôle ne s'affiche que quand on maintient R (discret : on est tous côte à côte)

  // ---------- Réseau (WebSocket) ----------
  const others = new Map();   // pseudo -> {x, y, tx, ty, c}
  let ws = null, retry = 0, netStatus = '', session = null, lastSent = '';
  const tx = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  function connect() {
    if (!CFG.wsUrl || !session) { netStatus = 'Mode solo (pas de serveur)'; return; }
    netStatus = retry ? 'Connexion au serveur… (il se réveille, jusqu\'à 1 min)' : 'Connexion…';
    ws = new WebSocket(CFG.wsUrl);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'auth', pseudo: session.pseudo, token: session.token }));
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'auth_ok') { retry = 0; netStatus = 'En ligne'; toMenu(''); }
      else if (m.t === 'rooms') renderRooms(m.rooms);
      else if (m.t === 'joined') enterRoom(m);
      else if (m.t === 'left') toMenu('');
      else if (m.t === 'join_fail') setMenuMsg({ started: 'Cette partie a déjà commencé.', full: 'Cette partie est pleine.', gone: 'Cette partie n\'existe plus.', toomany: 'Trop de parties en même temps.' }[m.error] || 'Impossible de rejoindre.');
      else if (m.t === 'start_fail') { barMsg = 'Il faut au moins ' + m.min + ' joueurs pour lancer.'; renderBar(true); }
      else if (m.t === 'role') { role = m.role; mates = m.mates || []; barMsg = ''; if (role) showReveal(); renderBar(true); }
      else if (m.t === 'color_ok') { me.c = m.c; panelMsg = ''; closePanel(); }
      else if (m.t === 'color_fail') { panelMsg = m.error === 'taken' ? 'Cette couleur est déjà prise.' : 'Rapproche-toi de l\'ordinateur.'; renderPanel(); }
      else if (m.t === 'auth_fail') { localStorage.removeItem(KEY); netStatus = m.error; ws.onclose = null; setTimeout(() => location.reload(), 1500); }
      else if (m.t === 'replaced') { netStatus = 'Ce compte est ouvert ailleurs.'; ws.onclose = null; toMenu('Ce compte est ouvert ailleurs.'); }
      else if (m.t === 'full') { netStatus = 'Le serveur est plein.'; ws.onclose = null; toMenu('Le serveur est plein.'); }
      else if (m.t === 'pos') { me.x = m.x; me.y = m.y; others.forEach(o => { o.x = o.tx; o.y = o.ty; }); }
      else if (m.t === 'state' && screen === 'room') {
        const present = new Set();
        m.players.forEach(p => {
          if (p.p === session.pseudo) return;
          present.add(p.p);
          const o = others.get(p.p);
          if (o) { o.tx = p.x; o.ty = p.y; o.c = p.c; } else others.set(p.p, { x: p.x, y: p.y, tx: p.x, ty: p.y, c: p.c });
        });
        [...others.keys()].forEach(k => { if (!present.has(k)) others.delete(k); });
        host = m.host; phase = m.phase; impostors = m.impostors; roomCount = m.players.length;
        if (phase === 'lobby' && role) { role = null; mates = []; }
        if (panel) renderPanel();
        renderBar();
      }
    };
    ws.onclose = () => { others.clear(); retry++; netStatus = 'Reconnexion…'; toMenu('Connexion perdue, reconnexion…'); setTimeout(connect, Math.min(1000 * retry, 5000)); };
    ws.onerror = () => {};
  }
  setInterval(() => {
    if (screen !== 'room' || !ws || ws.readyState !== 1) return;
    const s = Math.round(me.x) + ',' + Math.round(me.y);
    if (s === lastSent) return;
    lastSent = s; ws.send(JSON.stringify({ t: 'move', x: me.x, y: me.y }));
  }, 33);
  const keys = {};
  const typing = e => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
  addEventListener('keydown', e => { if (typing(e)) return; keys[e.code] = true; if (e.code.startsWith('Arrow')) e.preventDefault(); });
  addEventListener('keyup', e => { keys[e.code] = false; });

  // ---------- Menu : créer / rejoindre une partie ----------
  let menu = null, menuList = null, menuMsgEl = null, menuSig = '', lastRooms = [];
  function buildMenu() {
    menu = el('div', 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(10,13,20,.94);z-index:60');
    const box = el('div', 'width:min(580px,92vw);max-height:88vh;overflow:auto;background:#1b2130;border:2px solid #4a5a80;border-radius:12px;padding:22px;color:#fff;font:15px system-ui;box-sizing:border-box');
    box.appendChild(el('div', 'font-weight:bold;font-size:22px;margin-bottom:4px', 'Among CFPT'));
    box.appendChild(el('div', 'color:#9aa6c0;margin-bottom:16px', 'Connecté : ' + session.pseudo));
    const row = el('div', 'display:flex;gap:8px;margin-bottom:18px');
    const inp = el('input', 'flex:1;padding:9px 10px;border-radius:7px;border:1px solid #4a5a80;background:#10141f;color:#fff;font:15px system-ui;min-width:0');
    inp.placeholder = 'Nom de ta partie (facultatif)'; inp.maxLength = 24;
    const create = () => tx({ t: 'create', name: inp.value });
    inp.onkeydown = e => { if (e.key === 'Enter') create(); };
    const btn = el('button', 'padding:9px 14px;border-radius:7px;border:0;background:#3b6bff;color:#fff;font:bold 15px system-ui;cursor:pointer', 'Créer une partie');
    btn.onclick = create;
    row.appendChild(inp); row.appendChild(btn); box.appendChild(row);
    box.appendChild(el('div', 'font-weight:bold;margin-bottom:8px', 'Parties en cours'));
    menuList = el('div'); box.appendChild(menuList);
    menuMsgEl = el('div', 'margin-top:12px;color:#ff8c8c;min-height:18px;font-size:14px'); box.appendChild(menuMsgEl);
    menu.appendChild(box); document.body.appendChild(menu);
    menuSig = ''; renderRooms(lastRooms);
  }
  function setMenuMsg(t) { if (menuMsgEl) menuMsgEl.textContent = t || ''; }
  function renderRooms(list) {
    lastRooms = list || [];
    if (!menu) return;
    const sig = JSON.stringify(lastRooms);
    if (sig === menuSig) return;                  // on ne reconstruit que si la liste change (sinon les clics sont perdus)
    menuSig = sig; menuList.innerHTML = '';
    if (!lastRooms.length) { menuList.appendChild(el('div', 'color:#9aa6c0', 'Aucune partie pour l\'instant. Crée la première !')); return; }
    lastRooms.forEach(r => {
      const row = el('div', 'display:flex;align-items:center;gap:10px;padding:10px 12px;margin-bottom:8px;background:#10141f;border:1px solid #2c3652;border-radius:8px');
      const info = el('div', 'flex:1;min-width:0');
      info.appendChild(el('div', 'font-weight:bold;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', r.name));
      info.appendChild(el('div', 'font-size:13px;color:#9aa6c0', 'Host : ' + r.host + ' · ' + r.count + '/' + r.max + ' joueurs · ' + (r.state === 'lobby' ? 'en attente' : 'en cours')));
      const ok = r.state === 'lobby' && r.count < r.max;
      const b = el('button', 'padding:8px 14px;border-radius:7px;border:0;font:bold 14px system-ui;color:#fff;background:' + (ok ? '#1f9d3a;cursor:pointer' : '#444a5a;cursor:not-allowed'), 'Rejoindre');
      if (ok) b.onclick = () => tx({ t: 'join', id: r.id });
      row.appendChild(info); row.appendChild(b); menuList.appendChild(row);
    });
  }
  function toMenu(msg) {
    screen = 'menu'; role = null; mates = []; barMsg = '';
    closePanel(); destroyBar(); hideReveal();
    if (!menu && session) buildMenu();
    setMenuMsg(msg);
    tx({ t: 'list' });
  }
  function enterRoom(m) {
    screen = 'room'; roomName = m.name; me.x = m.x; me.y = m.y; me.c = null; lastSent = '';
    others.clear(); role = null; mates = []; barMsg = ''; phase = 'lobby'; impostors = 1; roomCount = 1; host = '';
    if (menu) { menu.remove(); menu = null; menuList = null; menuMsgEl = null; menuSig = ''; }
    buildBar(); renderBar(true);
  }

  // ---------- Barre de la partie (host, imposteurs, lancer, quitter) ----------
  let bar = null, barSig = '';
  function buildBar() {
    destroyBar();
    bar = el('div', 'position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:40;background:rgba(20,26,40,.94);border:2px solid #4a5a80;border-radius:10px;padding:8px 12px;color:#fff;font:14px system-ui;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:center;max-width:94vw');
    document.body.appendChild(bar); barSig = '';
  }
  function destroyBar() { if (bar) { bar.remove(); bar = null; } }
  function btn(text, onclick, bgc, enabled) {
    const b = el('button', 'padding:6px 12px;border-radius:7px;border:0;color:#fff;font:bold 14px system-ui;background:' + (enabled === false ? '#444a5a;cursor:not-allowed' : (bgc || '#3b6bff') + ';cursor:pointer'), text);
    if (enabled !== false) b.onclick = onclick;
    return b;
  }
  function renderBar(force) {
    if (!bar || !session) return;
    const isHost = host === session.pseudo;
    const sig = [roomName, host, phase, impostors, roomCount, role, isHost, barMsg].join('|');
    if (!force && sig === barSig) return;
    barSig = sig; bar.innerHTML = '';
    bar.appendChild(el('span', 'font-weight:bold', roomName));
    bar.appendChild(el('span', 'color:#9aa6c0', 'Host : ' + host + ' · ' + roomCount + ' joueur(s)'));
    if (phase === 'lobby') {
      if (isHost) {
        bar.appendChild(btn('−', () => tx({ t: 'impostors', n: Math.max(1, impostors - 1) }), '#555d75', impostors > 1));
        bar.appendChild(el('span', '', 'Imposteurs : ' + impostors));
        bar.appendChild(btn('+', () => tx({ t: 'impostors', n: Math.min(3, impostors + 1) }), '#555d75', impostors < 3));
        bar.appendChild(btn('Lancer la partie', () => { barMsg = ''; tx({ t: 'start' }); }, '#1f9d3a'));
      } else bar.appendChild(el('span', 'color:#ffe36b', 'Imposteurs : ' + impostors + ' · en attente du host…'));
    } else {
      if (isHost) bar.appendChild(btn('Terminer la partie', () => tx({ t: 'end' }), '#c28a1c'));
      else bar.appendChild(el('span', 'color:#ffe36b', 'Partie en cours'));
    }
    bar.appendChild(btn('Quitter', () => tx({ t: 'leave' }), '#a33'));
    if (barMsg) bar.appendChild(el('span', 'color:#ff8c8c;width:100%;text-align:center', barMsg));
  }

  // ---------- Révélation du rôle ----------
  let reveal = null, revealTimer = 0;
  function hideReveal() { clearTimeout(revealTimer); if (reveal) { reveal.remove(); reveal = null; } }
  function showReveal() {
    hideReveal();
    const imp = role === 'impostor';
    // petite pastille discrète en haut à droite, quelques secondes seulement
    reveal = el('div', 'position:fixed;top:10px;right:10px;z-index:80;cursor:pointer;padding:6px 10px;border-radius:7px;font:12px system-ui;color:#fff;background:' + (imp ? 'rgba(110,20,20,.85)' : 'rgba(25,45,100,.85)'));
    reveal.textContent = 'Rôle : ' + (imp ? 'imposteur' : 'équipier') + (imp && mates.length > 1 ? ' (avec ' + mates.filter(n => n !== session.pseudo).join(', ') + ')' : '') + ' — maintiens R pour revoir';
    reveal.onclick = hideReveal;
    document.body.appendChild(reveal);
    revealTimer = setTimeout(hideReveal, 4000);
  }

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
      if (!used) b.onclick = () => tx({ t: 'color', c: i });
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
    if (typing(e)) return;
    if (e.code === 'Escape') { closePanel(); hideReveal(); }
    else if (e.code === 'KeyE' && !e.repeat && session && screen === 'room' && nearComputer()) { panel ? closePanel() : openPanel(); }
  });

  function step(dt) {
    const k = 1 - Math.exp(-dt / 0.12); // lissage des autres joueurs (indépendant de la fréquence d'images)
    others.forEach(o => { o.mv = Math.hypot(o.tx - o.x, o.ty - o.y) > 1.2; if (Math.abs(o.tx - o.x) > 1.5) o.f = o.tx > o.x ? 1 : -1; o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; });
    if (screen !== 'room') return;
    let dx = 0, dy = 0;
    if (keys.KeyA || keys.ArrowLeft) dx -= 1;
    if (keys.KeyD || keys.ArrowRight) dx += 1;
    if (keys.KeyW || keys.ArrowUp) dy -= 1;
    if (keys.KeyS || keys.ArrowDown) dy += 1;
    me.mv = !!(dx || dy);
    if (dx) me.f = dx > 0 ? 1 : -1;
    if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
    if (panel) { dx = 0; dy = 0; if (!nearComputer()) closePanel(); }
    const nx = me.x + dx * SPEED * dt, ny = me.y + dy * SPEED * dt;
    if (walkable(nx, ny)) { me.x = nx; me.y = ny; }              // chemin libre : on avance
    else {
      const okx = walkable(nx, me.y), oky = walkable(me.x, ny);
      if (okx) me.x = nx;                                         // sinon on glisse le long du mur
      if (oky) me.y = ny;
      if (!okx && !oky && (dx === 0 || dy === 0) && (dx || dy)) {  // coin : petit coup de pouce sur le côté pour ne pas rester accroché
        for (const d of [4, 8, 12, 16]) {
          let done = false;
          for (const s of [-1, 1]) {
            const px = dx ? nx : me.x + s * d, py = dx ? me.y + s * d : ny;
            if (walkable(px, py)) {
              const k = Math.min(d, SPEED * dt);
              if (dx) { me.x = nx; me.y += s * k; } else { me.y = ny; me.x += s * k; }
              done = true; break;
            }
          }
          if (done) break;
        }
      }
    }
  }

  // ---------- Personnage : une image de base recolorée en 10 couleurs ----------
  let CH = 44;                                  // hauteur du personnage à l'écran (pixels)
  const charImg = new Image(); charImg.src = 'personnage.png?v=1';
  const tints = {};
  function tinted(ci) {
    const key = Number.isInteger(ci) ? ci : -1;
    if (tints[key]) return tints[key];
    if (!charImg.complete || !charImg.naturalWidth) return null;
    const cv = document.createElement('canvas'); cv.width = charImg.naturalWidth; cv.height = charImg.naturalHeight;
    const c = cv.getContext('2d'); c.drawImage(charImg, 0, 0);
    const hex = key >= 0 ? COLORS[key] : '#9aa0ae';
    const cr = parseInt(hex.slice(1, 3), 16) / 255, cg = parseInt(hex.slice(3, 5), 16) / 255, cb = parseInt(hex.slice(5, 7), 16) / 255;
    const id = c.getImageData(0, 0, cv.width, cv.height), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 254) { d[i + 3] = 255; continue; }        // reflets du casque : on ne les colore pas
      const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
      if (mx && (mx - mn) / mx < 0.3) { d[i] *= cr; d[i + 1] *= cg; d[i + 2] *= cb; }   // pixels blancs/gris = le corps
    }
    c.putImageData(id, 0, 0);
    return (tints[key] = cv);
  }
  function drawPlayer(ctx, x, y, name, ci, nameColor, face, moving) {
    const feet = y + SIZE / 2, sc = CH / (charImg.naturalHeight || 1), w = charImg.naturalWidth * sc;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, feet - 2, w / 2.4, 5, 0, 0, 6.2832); ctx.fill();
    const t = tinted(ci);
    if (t) {
      // marche : le corps monte et descend un peu, les deux jambes se lèvent à tour de rôle
      const ph = performance.now() / 85, sn = moving ? Math.sin(ph) : 0, bob = moving ? Math.abs(sn) * 1.5 : 0;
      const sw = t.width, sh = t.height, cut = Math.round(sh * 0.86), mid = Math.round(sw * 0.53), top = feet - CH - bob;
      ctx.save(); ctx.translate(x, 0); if (face < 0) ctx.scale(-1, 1);
      ctx.drawImage(t, 0, 0, sw, cut, -w / 2, top, w, cut * sc);                       // haut du corps
      const leg = (sx, swid, k) => ctx.drawImage(t, sx, cut - 2, swid, sh - cut + 2,    // une jambe
        -w / 2 + sx * sc + k * 1.2, top + (cut - 2) * sc - Math.max(0, k) * 2.5 + bob, swid * sc, (sh - cut + 2) * sc);
      leg(0, mid, sn); leg(mid, sw - mid, -sn);
      ctx.restore();
    } else { ctx.fillStyle = '#9aa0ae'; ctx.fillRect(x - SIZE / 2, y - SIZE / 2, SIZE, SIZE); }
    ctx.font = 'bold ' + (13 / ZOOM).toFixed(1) + 'px system-ui'; ctx.textAlign = 'center';
    ctx.lineWidth = 3 / ZOOM; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(name, x, feet - CH - 4);
    ctx.fillStyle = nameColor || '#fff'; ctx.fillText(name, x, feet - CH - 4);
  }

  function draw(ctx, pseudo) {
    ctx.clearRect(0, 0, W, H);
    const inMap = screen === 'room' && phase === 'playing';
    ZOOM = inMap ? 1.6 : 1; CH = inMap ? 40 : 44; SIZE = inMap ? 18 : 28; SPEED = inMap ? 150 : 230;   // sur la carte : vue zoomée, un joueur = environ 1/10 de la hauteur de l'écran, comme dans le vrai jeu
    let camx = 0, camy = 0;
    if (inMap) {                                   // la caméra suit le joueur sur la grande carte
      const vw = W / ZOOM, vh = H / ZOOM;
      camx = Math.min(Math.max(me.x - vw / 2, 0), WORLD_W - vw); camy = Math.min(Math.max(me.y - vh / 2, 0), WORLD_H - vh);
      ctx.fillStyle = '#15171f'; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.scale(ZOOM, ZOOM); ctx.translate(-Math.round(camx), -Math.round(camy));
      if (mapImg.complete && mapImg.naturalWidth) ctx.drawImage(mapImg, 0, 0, WORLD_W, WORLD_H);
    } else if (bg.complete && bg.naturalWidth) ctx.drawImage(bg, 0, 0, W, H);
    else { ctx.fillStyle = '#2b2f3a'; ctx.fillRect(0, 0, W, H); }
    if (screen !== 'room') return;
    const iAmImp = role === 'impostor';
    const all = [...others.entries()].map(([n, o]) => ({ n, o, y: o.y })).concat([{ n: pseudo, o: me, y: me.y, me: true }]).sort((p, q) => p.y - q.y);
    all.forEach(e => e.me ? drawPlayer(ctx, me.x, me.y, pseudo, me.c, iAmImp && peek() ? '#ff6b6b' : '#fff', me.f, me.mv)
      : drawPlayer(ctx, e.o.x, e.o.y, e.n, e.o.c, iAmImp && peek() && mates.includes(e.n) ? '#ff6b6b' : '#fff', e.o.f, e.o.mv));
    if (inMap) ctx.restore();
    if (nearComputer() && !panel) {
      const txt = 'Appuie sur E : ordinateur (choisir ma couleur)'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(txt, W / 2, H - 20); ctx.fillStyle = '#ffe36b'; ctx.fillText(txt, W / 2, H - 20);
    }
    if (role && peek()) {
      const rt = 'Rôle : ' + (iAmImp ? 'imposteur' : 'équipier');
      ctx.font = '12px system-ui'; ctx.textAlign = 'right'; ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(rt, W - 14, 18); ctx.fillStyle = iAmImp ? '#ff8a8a' : '#9db9ff'; ctx.fillText(rt, W - 14, 18);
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
    if (!menu) buildMenu();
    if (running) return; running = true;
    const ctx = $('cv').getContext('2d');
    let last = performance.now();
    (function loop(now) {
      now = now || performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)); last = now;
      step(dt); draw(ctx, s.pseudo); requestAnimationFrame(loop);
    })();
  }

  // ---------- Mise à jour automatique : si une nouvelle version du jeu est publiée, la page se recharge ----------
  const myScript = document.querySelector('script[src^="app.js"]'), myVer = myScript ? myScript.getAttribute('src') : '';
  let updBanner = null;
  setInterval(async () => {
    try {
      const t = await fetch('index.html?t=' + Date.now(), { cache: 'no-store' }).then(r => r.text());
      const m = /app\.js\?v=\d+/.exec(t);
      if (!m || m[0] === myVer) return;
      if (screen === 'menu') { location.reload(); return; }
      if (!updBanner) {
        updBanner = el('div', 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:90;padding:6px 12px;border-radius:7px;background:rgba(40,90,40,.92);color:#fff;font:13px system-ui', 'Nouvelle version disponible : elle se chargera quand tu reviendras au menu.');
        document.body.appendChild(updBanner);
      }
    } catch (e) {}
  }, 60000);

  const s = loadSession();
  if (s) start(s);
})();
