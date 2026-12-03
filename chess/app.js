import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/dist/esm/chess.js';
import { SPRITE } from './pieces.js?v=2';
const CFG = window.CHESS_CONFIG;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
document.body.insertAdjacentHTML('afterbegin', SPRITE);
const glyph = (t, c) => `<svg class="pc ${c}" viewBox="0 0 45 45"><use href="#p${c}${t}"/></svg>`;

// ------------------------------------------------------------ état
const S = {
  me: null, session: null, ws: null, game: null, chess: new Chess(), sel: null, legal: [], drag: null,
  flip: false, tab: 'play', queue: null, incoming: [], outgoing: null, online: null,
  lb: null, hist: null, histWho: null, pendingMove: false, retry: 0, sound: true, drawIn: false, drawOut: false, connected: false,
};
try { S.sound = localStorage.getItem('sc_sound') !== '0'; } catch (e) { /* ok */ }

// ------------------------------------------------------------ thème & son
function setTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('sc_theme', t); } catch (e) { /* ok */ } document.querySelectorAll('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.th === t)); }
try { setTheme(localStorage.getItem('sc_theme') || 'sov'); } catch (e) { setTheme('sov'); }
document.querySelectorAll('#themeSeg button').forEach((b) => b.onclick = () => setTheme(b.dataset.th));
$('soundBtn').textContent = S.sound ? '🔊' : '🔇';
$('soundBtn').onclick = () => { S.sound = !S.sound; $('soundBtn').textContent = S.sound ? '🔊' : '🔇'; try { localStorage.setItem('sc_sound', S.sound ? '1' : '0'); } catch (e) { /* ok */ } };
// ------------------------------------------------------------ personnalisation
const BOARDS = [['Thème', null, null], ['Violet', '#cdbcf3', '#6a47b8'], ['Vert', '#eeeed2', '#769656'], ['Bois', '#f0d9b5', '#b58863'], ['Bleu', '#dee3e6', '#8ca2ad'], ['Ardoise', '#9aa0b4', '#4a5068'], ['Rose', '#f3d6d6', '#b25a5a']];
const PIECES = [['Ivoire & ébène', '#ebe5d9', '#34303a'], ['Blanc & noir', '#ffffff', '#141414'], ['Or & argent', '#e6c86e', '#7f8a99'], ['Violet', '#d9c8ff', '#3b1d73'], ['Rouge & bleu', '#e8837a', '#3f5f9a']];
const DEF = { bl: null, bd: null, pw: '#ebe5d9', pb: '#34303a', br: 95 };
S.cfg = { ...DEF };
try { Object.assign(S.cfg, JSON.parse(localStorage.getItem('sc_cfg') || '{}')); } catch (e) { /* ok */ }
function applyCfg() {
  const r = document.documentElement.style, c = S.cfg;
  if (c.bl && c.bd) { r.setProperty('--sq-l', c.bl); r.setProperty('--sq-d', c.bd); } else { r.removeProperty('--sq-l'); r.removeProperty('--sq-d'); }
  r.setProperty('--pwf', c.pw); r.setProperty('--pbf', c.pb); r.setProperty('--pbright', String(c.br / 100));
  try { localStorage.setItem('sc_cfg', JSON.stringify(c)); } catch (e) { /* ok */ }
}
applyCfg();
function closeCfg() { const m = $('cfgPanel'); if (m) m.remove(); }
function openCfg() {
  if ($('cfgPanel')) { closeCfg(); return; }
  const p = document.createElement('div'); p.id = 'cfgPanel'; p.className = 'cfg';
  const sw = (l, d) => `<span class="swb"><i style="background:${l || 'var(--sq-l)'}"></i><i style="background:${d || 'var(--sq-d)'}"></i></span>`;
  p.innerHTML = `<div class="row" style="justify-content:space-between"><b>Personnaliser</b><button class="btn sm" id="cfgX">✕</button></div>
    <h4>Couleur du plateau</h4><div class="presets" id="cfgBoards">${BOARDS.map((b, i) => `<button data-i="${i}" title="${b[0]}">${sw(b[1], b[2])}<small>${b[0]}</small></button>`).join('')}</div>
    <div class="row cust"><label>Cases claires <input type="color" id="cBl"></label><label>Cases foncées <input type="color" id="cBd"></label></div>
    <h4>Couleur des pièces</h4><div class="presets" id="cfgPieces">${PIECES.map((b, i) => `<button data-i="${i}" title="${b[0]}">${sw(b[1], b[2])}<small>${b[0]}</small></button>`).join('')}</div>
    <div class="row cust"><label>Blanches <input type="color" id="cPw"></label><label>Noires <input type="color" id="cPb"></label></div>
    <h4>Éclat des pièces <span class="muted small" id="brVal"></span></h4><input type="range" id="cBr" min="55" max="110" step="1" style="width:100%">
    <button class="btn sm" id="cfgReset" style="margin-top:12px">Réinitialiser</button>`;
  document.body.appendChild(p);
  const cssv = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const sync = () => {
    const c = S.cfg;
    $('cBl').value = c.bl || cssv('--sq-l'); $('cBd').value = c.bd || cssv('--sq-d');
    $('cPw').value = c.pw; $('cPb').value = c.pb; $('cBr').value = c.br; $('brVal').textContent = c.br + ' %';
  };
  const upd = () => { applyCfg(); sync(); renderBoard(); renderBars(); };
  $('cfgX').onclick = closeCfg;
  p.querySelectorAll('#cfgBoards button').forEach((b) => b.onclick = () => { const x = BOARDS[b.dataset.i]; S.cfg.bl = x[1]; S.cfg.bd = x[2]; upd(); });
  p.querySelectorAll('#cfgPieces button').forEach((b) => b.onclick = () => { const x = PIECES[b.dataset.i]; S.cfg.pw = x[1]; S.cfg.pb = x[2]; upd(); });
  $('cBl').oninput = (e) => { if (!S.cfg.bd) S.cfg.bd = cssv('--sq-d'); S.cfg.bl = e.target.value; applyCfg(); };
  $('cBd').oninput = (e) => { if (!S.cfg.bl) S.cfg.bl = cssv('--sq-l'); S.cfg.bd = e.target.value; applyCfg(); };
  $('cPw').oninput = (e) => { S.cfg.pw = e.target.value; applyCfg(); };
  $('cPb').oninput = (e) => { S.cfg.pb = e.target.value; applyCfg(); };
  $('cBr').oninput = (e) => { S.cfg.br = Number(e.target.value); applyCfg(); $('brVal').textContent = S.cfg.br + ' %'; };
  $('cfgReset').onclick = () => { S.cfg = { ...DEF }; upd(); };
  sync();
}
$('cfgBtn').onclick = (e) => { e.stopPropagation(); openCfg(); };
document.addEventListener('pointerdown', (e) => { const m = $('cfgPanel'); if (m && !m.contains(e.target) && e.target.id !== 'cfgBtn') closeCfg(); });
let actx = null;
function beep(freq, dur = 0.08, vol = 0.08, type = 'sine') {
  if (!S.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
  } catch (e) { /* ok */ }
}
const sMove = () => beep(320, 0.07, 0.1, 'triangle');
const sCapture = () => { beep(220, 0.09, 0.14, 'square'); };
const sCheck = () => { beep(520, 0.12, 0.09); };
const sEnd = (win) => { beep(win ? 660 : 200, 0.25, 0.12); setTimeout(() => beep(win ? 880 : 150, 0.3, 0.12), 180); };

// ------------------------------------------------------------ comptes (Supabase, clé publique)
async function rpc(name, args) {
  const res = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.anonKey }, body: JSON.stringify(args) });
  return res.json();
}
const ERR = { bad_login: 'Pseudo ou mot de passe incorrect.', locked: 'Trop d\'essais. Réessaie dans 5 minutes.', pseudo_taken: 'Ce pseudo est déjà pris.', bad_pseudo: 'Pseudo invalide (3 à 16 caractères : lettres, chiffres, _ ou -).', bad_password: 'Mot de passe : 6 caractères minimum.' };
const avatars = new Map();
async function avatarOf(p) {
  const k = p.toLowerCase();
  if (avatars.has(k)) return avatars.get(k);
  avatars.set(k, null);
  try { const r = await rpc('acct_get_avatar', { p_pseudo: p }); if (r && r.ok && r.img) avatars.set(k, 'data:image/jpeg;base64,' + r.img); } catch (e) { /* ok */ }
  return avatars.get(k);
}
const avatarHtml = (p) => `<div class="avatar" data-p="${esc(p)}">${esc(p[0] || '?').toUpperCase()}</div>`;
function hydrateAvatars() {
  document.querySelectorAll('.avatar[data-p]').forEach(async (el) => {
    const img = await avatarOf(el.dataset.p);
    if (img) { el.style.backgroundImage = `url(${img})`; el.textContent = ''; }
  });
}

// ------------------------------------------------------------ session
function tokenValid(t) { const e = parseInt(String(t || '').split('.')[0], 10); return e && e > Date.now() / 1000 + 60; }
function saveSession(s) { S.session = s; try { localStorage.setItem('sc_session', JSON.stringify(s)); } catch (e) { /* ok */ } }
function logout(msg) {
  S.session = null; S.me = null; try { localStorage.removeItem('sc_session'); } catch (e) { /* ok */ }
  if (S.ws) { S.ws.onclose = null; try { S.ws.close(); } catch (e) { /* ok */ } S.ws = null; }
  S.game = null; S.connected = false;
  showLogin(msg);
}
function showLogin(msg) {
  $('mainView').classList.add('hidden'); $('loginView').classList.remove('hidden'); $('meChip').classList.add('hidden');
  $('lerr').textContent = msg || ''; setStatus(false, 'Hors ligne');
}
let registerMode = false;
$('lswitch').onclick = (e) => { e.preventDefault(); registerMode = !registerMode; $('lbtn').textContent = registerMode ? 'Créer mon compte' : 'Se connecter'; $('lswitch').textContent = registerMode ? 'J\'ai déjà un compte' : 'Pas de compte ? En créer un'; $('lpass').autocomplete = registerMode ? 'new-password' : 'current-password'; };
$('loginForm').onsubmit = async (e) => {
  e.preventDefault(); $('lerr').textContent = ''; $('lbtn').disabled = true;
  try {
    const r = await rpc(registerMode ? 'acct_register' : 'acct_login', { p_pseudo: $('lpseudo').value.trim(), p_pass: $('lpass').value });
    if (!r || !r.ok) $('lerr').textContent = ERR[r && r.error] || 'Erreur du serveur de comptes.';
    else { $('lpass').value = ''; saveSession({ pseudo: r.pseudo, token: r.token }); start(); }
  } catch (err) { $('lerr').textContent = 'Impossible de joindre le serveur de comptes.'; }
  $('lbtn').disabled = false;
};

// ------------------------------------------------------------ réseau
function setStatus(on, txt) { $('dotc').classList.toggle('on', on); $('statusTxt').textContent = txt; }
function send(o) { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(o)); }
function connect() {
  if (!S.session) return;
  setStatus(false, S.retry ? 'Connexion au serveur… (il se réveille, jusqu\'à 1 min)' : 'Connexion…');
  const ws = new WebSocket(CFG.wsUrl); S.ws = ws;
  ws.onopen = () => ws.send(JSON.stringify({ t: 'auth', pseudo: S.session.pseudo, token: S.session.token }));
  ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } handle(m); };
  ws.onclose = () => {
    if (S.ws !== ws) return;
    S.connected = false; S.queue = null; setStatus(false, 'Reconnexion…');
    S.retry++; setTimeout(() => { if (S.session && S.ws === ws) connect(); }, Math.min(1000 * S.retry, 5000));
    renderSide();
  };
  ws.onerror = () => { /* onclose gère la suite */ };
}
setInterval(() => send({ t: 'ping' }), 20000);

function handle(m) {
  switch (m.t) {
    case 'auth_ok': S.me = m.me; S.connected = true; S.retry = 0; setStatus(true, 'En ligne'); renderChip(); $('loginView').classList.add('hidden'); $('mainView').classList.remove('hidden'); renderAll(); if (S.tab === 'rank') send({ t: 'leaderboard' }); break;
    case 'auth_fail': logout(m.error); break;
    case 'replaced': S.session = null; if (S.ws) { S.ws.onclose = null; } toast('Connecté ailleurs : cette page est déconnectée.'); setStatus(false, 'Connecté ailleurs'); break;
    case 'me': S.me = m.me; renderChip(); renderSide(); break;
    case 'online': S.online = m; if (!S.game || S.game.over) renderSide(); break;
    case 'queue': S.queue = m.state === 'searching' ? m : null; renderSide(); break;
    case 'game': startGame(m); break;
    case 'move': onMove(m); break;
    case 'illegal': if (S.game) { S.chess.load(m.fen); S.pendingMove = false; S.sel = null; S.legal = []; renderBoard(); } toast(m.error); break;
    case 'over': onOver(m); break;
    case 'draw_offer': S.drawIn = true; renderSide(); beep(500, 0.1); break;
    case 'draw_sent': S.drawOut = true; renderSide(); break;
    case 'draw_declined': S.drawIn = false; if (S.drawOut) toast('Nulle refusée.'); S.drawOut = false; renderSide(); break;
    case 'challenge_in': S.incoming = S.incoming.filter((c) => c.from !== m.from).concat([m]); beep(600, 0.1); beep(760, 0.12); renderBanner(); renderSide(); break;
    case 'challenge_cancel': S.incoming = S.incoming.filter((c) => c.from !== m.from); renderBanner(); renderSide(); break;
    case 'challenge_sent': S.outgoing = m.to; renderSide(); break;
    case 'challenge_end': S.outgoing = null; if (m.why && m.to) toast(`Défi à ${m.to} : ${m.why}.`); renderSide(); break;
    case 'leaderboard': S.lb = m.rows; if (S.tab === 'rank') renderSide(); break;
    case 'history': S.hist = m.rows; S.histWho = m.pseudo; if (S.tab === 'hist') renderSide(); break;
    case 'error': toast(m.error); break;
    default: break;
  }
}

// ------------------------------------------------------------ partie
function startGame(m) {
  S.chess.load(m.fen);
  S.game = { ...m, over: null, sans: m.moves || [], clocksAt: Date.now() };
  S.flip = m.color === 'b'; S.sel = null; S.legal = []; S.queue = null; S.outgoing = null; S.incoming = []; S.pendingMove = false;
  S.drawIn = !!m.drawOffer && m.drawOffer !== m.color; S.drawOut = !!m.drawOffer && m.drawOffer === m.color;
  $('overlay').innerHTML = ''; renderBanner(); renderAll(); sMove();
}
function onMove(m) {
  const g = S.game; if (!g || g.id !== m.id) return;
  const mine = (m.plies % 2 === 1 ? 'w' : 'b') === g.color;
  const same = S.chess.fen() === m.fen;
  if (!same) { S.chess.load(m.fen); if (!mine) S.anim = mkAnim(m.from, m.to); }
  g.sans = (g.sans || []).slice(0, m.plies - 1).concat([m.san]);
  g.last = { from: m.from, to: m.to }; g.clocks = m.clocks; g.clocksAt = Date.now(); g.turn = m.turn; g.plies = m.plies;
  S.pendingMove = false; S.sel = null; S.legal = []; S.drawIn = false; S.drawOut = false;
  if (/x/.test(m.san)) sCapture(); else sMove();
  if (/[+#]/.test(m.san)) sCheck();
  if (mine && same) updateHint(); else renderBoard();
  renderBars(); renderSide();
}
function onOver(m) {
  const g = S.game; if (!g || g.id !== m.id) return;
  g.over = m; S.drawIn = S.drawOut = false; S.sel = null; S.legal = [];
  if (m.fen && S.chess.fen() !== m.fen) S.chess.load(m.fen);
  if (!m.aborted && typeof m.elo === 'number' && S.me) { S.me.elo = m.elo; renderChip(); send({ t: 'me' }); }
  renderAll(); showResult(m);
}
function showResult(m) {
  const g = S.game; const mineW = g.color === 'w';
  let title, cls;
  if (m.aborted) { title = 'Partie annulée'; cls = ''; }
  else if (m.result === '1/2-1/2') { title = 'Match nul'; cls = 'warn'; }
  else if ((m.result === '1-0') === mineW) { title = 'Victoire !'; cls = 'pos'; sEnd(true); }
  else { title = 'Défaite'; cls = 'neg'; sEnd(false); }
  const d = m.delta || 0;
  $('overlay').innerHTML = `<div class="modal"><div class="box"><h2 class="${cls}">${title}</h2><div class="muted">${esc(m.reason)}</div>
    ${m.aborted ? '<div class="muted small" style="margin-top:12px">Aucun point Elo gagné ni perdu.</div>' : `<div class="delta ${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '+' : ''}${d} Elo</div><div class="muted">Nouvel Elo : <b style="color:var(--text)">${m.elo}</b></div>${m.saved === false ? '<div class="small neg" style="margin-top:8px">Impossible d\'enregistrer la partie (base indisponible).</div>' : ''}`}
    <div class="row" style="margin-top:20px;justify-content:center"><button class="btn primary" id="again">Rejouer</button><button class="btn" id="closeR">Fermer</button></div></div></div>`;
  $('again').onclick = () => { $('overlay').innerHTML = ''; send({ t: 'queue_join' }); };
  $('closeR').onclick = () => { $('overlay').innerHTML = ''; };
}

// ------------------------------------------------------------ plateau
const files = 'abcdefgh';
function sqName(c, r) { return files[c] + (8 - r); } // c,r = colonne/ligne en FEN (r=0 en haut = rang 8)
function myTurn() { const g = S.game; return g && !g.over && S.chess.turn() === g.color && (g.plies || 0) >= 0; }
function renderBoard() {
  const b = $('board'); const g = S.game;
  const brd = S.chess.board();
  const last = g && g.last ? [g.last.from, g.last.to] : [];
  let chk = null;
  if (S.chess.inCheck()) { const t = S.chess.turn(); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const p = brd[r][c]; if (p && p.type === 'k' && p.color === t) chk = sqName(c, r); } }
  let html = '';
  for (let i = 0; i < 64; i++) {
    let r = Math.floor(i / 8), c = i % 8;
    if (S.flip) { r = 7 - r; c = 7 - c; }
    const n = sqName(c, r), p = brd[r][c];
    const light = (r + c) % 2 === 0;
    const legalT = S.legal.find((m) => m.to === n);
    const cls = ['sq', light ? 'l' : 'd', last.includes(n) ? 'hl' : '', S.sel === n ? 'sel' : '', chk === n ? 'chk' : ''].join(' ');
    const dragging = S.drag && S.drag.moved && S.drag.from === n;
    html += `<div class="${cls}" data-sq="${n}">${(i % 8 === 0) ? `<span class="co rk">${8 - r}</span>` : ''}${(i >= 56) ? `<span class="co f">${files[c]}</span>` : ''}${p ? `<span class="pw" style="${dragging ? 'opacity:.25' : ''}">${glyph(p.type, p.color)}</span>` : ''}${legalT ? (p ? '<span class="ring"></span>' : '<span class="dot"></span>') : ''}</div>`;
  }
  b.innerHTML = html;
  if (S.anim) { const an = S.anim; S.anim = null; flyPiece(an.from, an.to); if (an.rook) flyPiece(an.rook.from, an.rook.to); }
  updateHint();
}
// anime la pièce qui vient d'arriver en `to` depuis la case `from`
function mkAnim(from, to) {
  const an = { from, to }; const p = S.chess.get(to);
  if (p && p.type === 'k' && Math.abs(files.indexOf(from[0]) - files.indexOf(to[0])) === 2) {
    const rk = from[1]; an.rook = to[0] === 'g' ? { from: 'h' + rk, to: 'f' + rk } : { from: 'a' + rk, to: 'd' + rk };
  }
  return an;
}
function flyPiece(from, to) {
  const b = $('board'); const f = b.querySelector(`[data-sq="${from}"]`), t = b.querySelector(`[data-sq="${to}"]`);
  const pc = t && t.querySelector('.pw'); if (!f || !pc) return;
  const fr = f.getBoundingClientRect(), tr = t.getBoundingClientRect();
  pc.style.transition = 'none'; pc.style.transform = `translate(${fr.left - tr.left}px,${fr.top - tr.top}px)`; t.style.zIndex = 6;
  void pc.offsetWidth;
  pc.style.transition = 'transform .22s cubic-bezier(.25,.8,.25,1)'; pc.style.transform = 'translate(0,0)';
  setTimeout(() => { t.style.zIndex = ''; }, 260);
}
function updateHint() {
  const g = S.game;
  const h = $('hint');
  if (!g) h.textContent = 'Lance une partie pour jouer.';
  else if (g.over) h.textContent = 'Partie terminée.';
  else if (g.plies < 2) h.textContent = (S.chess.turn() === g.color ? 'À toi de jouer ! ' : 'Ton adversaire doit jouer. ') + 'Premier coup à jouer dans les 30 s, sinon la partie est annulée.';
  else h.textContent = S.chess.turn() === g.color ? 'À toi de jouer.' : 'Ton adversaire réfléchit…';
}
$('board').addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.sq'); if (!el) return;
  const sq = el.dataset.sq; const g = S.game;
  if (!g || g.over || S.pendingMove) return;
  if (S.sel && S.legal.some((m) => m.to === sq)) { tryMove(S.sel, sq, true); return; }
  const p = S.chess.get(sq);
  if (p && p.color === g.color && S.chess.turn() === g.color) {
    S.sel = sq; S.legal = S.chess.moves({ square: sq, verbose: true });
    S.drag = { from: sq, moved: false, x: e.clientX, y: e.clientY, piece: p };
    renderBoard();
  } else { S.sel = null; S.legal = []; renderBoard(); }
});
document.addEventListener('pointermove', (e) => {
  const d = S.drag; if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
    d.moved = true;
    const gh = document.createElement('div'); gh.className = 'ghost'; gh.id = 'ghost'; gh.innerHTML = glyph(d.piece.type, d.piece.color);
    const sz = $('board').getBoundingClientRect().width / 8; gh.style.width = gh.style.height = sz * 1.05 + 'px';
    document.body.appendChild(gh); renderBoard();
  }
  const gh = $('ghost'); if (gh) { gh.style.left = e.clientX + 'px'; gh.style.top = e.clientY + 'px'; }
});
document.addEventListener('pointerup', (e) => {
  const d = S.drag; if (!d) return; S.drag = null;
  const gh = $('ghost'); if (gh) gh.remove();
  if (d.moved) {
    const el = document.elementFromPoint(e.clientX, e.clientY); const t = el && el.closest && el.closest('.sq');
    if (t && S.legal.some((m) => m.to === t.dataset.sq)) { tryMove(d.from, t.dataset.sq, false); return; }
    S.sel = null; S.legal = [];
  }
  renderBoard();
});
function tryMove(from, to, anim) {
  const mv = S.legal.filter((m) => m.from === from && m.to === to);
  if (!mv.length) return;
  if (mv[0].promotion) { askPromotion(from, to, anim); return; }
  commitMove(from, to, undefined, anim);
}
function commitMove(from, to, promotion, anim) {
  let r; try { r = S.chess.move({ from, to, promotion }); } catch (e) { r = null; }
  if (!r) return;
  S.game.last = { from, to }; S.game.turn = S.chess.turn(); S.sel = null; S.legal = []; S.pendingMove = true; S.anim = anim ? mkAnim(from, to) : null;
  if (/x/.test(r.san)) sCapture(); else sMove();
  renderBoard();
  send({ t: 'move', from, to, promotion });
}
function askPromotion(from, to, anim) {
  const g = S.game; const col = g.color;
  const box = document.createElement('div'); box.className = 'promo';
  const bd = $('board').getBoundingClientRect(); const sz = bd.width / 8;
  let c = files.indexOf(to[0]); if (S.flip) c = 7 - c;
  box.style.left = bd.left + window.scrollX + c * sz + 'px'; box.style.top = bd.top + window.scrollY + (S.flip ? bd.height - sz * 4 : 0) + 'px';
  box.style.position = 'absolute';
  ['q', 'n', 'r', 'b'].forEach((t) => { const bt = document.createElement('button'); bt.innerHTML = glyph(t, col); bt.onclick = () => { box.remove(); bk.remove(); commitMove(from, to, t, anim); }; box.appendChild(bt); });
  const bk = document.createElement('div'); bk.style.cssText = 'position:fixed;inset:0;z-index:25'; bk.onclick = () => { box.remove(); bk.remove(); S.sel = null; S.legal = []; renderBoard(); };
  document.body.appendChild(bk); document.body.appendChild(box);
}

// ------------------------------------------------------------ barres joueurs + horloges
const fmt = (ms) => { ms = Math.max(0, ms); if (ms < 20000) return (ms / 1000).toFixed(1); const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const ORDER = ['q', 'r', 'b', 'n', 'p'];
function captures() { // cap[c][type] = nombre de pièces de couleur c déjà prises
  const cap = { w: {}, b: {} }; const g = S.game; if (!g) return cap;
  const ch = new Chess();
  for (const san of (g.sans || [])) {
    let r; try { r = ch.move(san); } catch (e) { break; }
    if (r && r.captured) { const c = r.color === 'w' ? 'b' : 'w'; cap[c][r.captured] = (cap[c][r.captured] || 0) + 1; }
  }
  return cap;
}
function capList(set, color) {
  const out = ORDER.filter((t) => set[t]).map((t) => `<span class="ci">${glyph(t, color)}${set[t] > 1 ? `<b>+${set[t]}</b>` : ''}</span>`).join('');
  return out || '<span class="muted">—</span>';
}
function barHtml(pseudo, elo, color, clockId, cap) {
  let caps = '';
  if (color && cap) { const opp = color === 'w' ? 'b' : 'w'; caps = `<div class="caps"><span class="cg" title="Pièces prises par ${esc(pseudo)}"><em>Pris</em>${capList(cap[opp], opp)}</span><span class="cg" title="Pièces perdues par ${esc(pseudo)}"><em>Perdu</em>${capList(cap[color], color)}</span></div>`; }
  return `${avatarHtml(pseudo)}<div class="pinfo"><div><span class="name">${esc(pseudo)}</span> <span class="pelo">${elo != null ? elo + ' Elo' : ''} ${color ? '· ' + (color === 'w' ? 'Blancs' : 'Noirs') : ''}</span></div>${caps}</div><div class="clock" id="${clockId}">10:00</div>`;
}
function renderBars() {
  const g = S.game; const top = $('topBar'), bot = $('botBar');
  if (!g) {
    top.innerHTML = barHtml('Adversaire', null, null, 'clkTop'); bot.innerHTML = barHtml(S.me ? S.me.pseudo : '—', S.me ? S.me.elo : null, null, 'clkBot'); hydrateAvatars(); return;
  }
  const opp = g.color === 'w' ? g.black : g.white, me = g.color === 'w' ? g.white : g.black;
  const cap = captures();
  top.innerHTML = barHtml(opp.pseudo, opp.elo, g.color === 'w' ? 'b' : 'w', 'clkTop', cap);
  bot.innerHTML = barHtml(me.pseudo, me.elo, g.color, 'clkBot', cap);
  hydrateAvatars(); tickClocks();
}
function tickClocks() {
  const g = S.game; if (!g) return;
  const now = Date.now(); const c = { ...g.clocks };
  const turn = S.chess.turn();
  const run = !g.over && (g.plies || 0) >= 2;
  if (run) c[turn] = Math.max(0, c[turn] - (now - g.clocksAt));
  const oppC = g.color === 'w' ? 'b' : 'w';
  const set = (id, col) => { const el = $(id); if (!el) return; el.textContent = fmt(c[col]); el.classList.toggle('run', run && turn === col); el.classList.toggle('low', run && turn === col && c[col] < 20000); };
  set('clkTop', oppC); set('clkBot', g.color);
}
setInterval(tickClocks, 100);

// ------------------------------------------------------------ panneau latéral
function renderChip() {
  const el = $('meChip'); if (!S.me) return;
  el.classList.remove('hidden');
  el.innerHTML = `${avatarHtml(S.me.pseudo)}<div><div style="font-weight:700;line-height:1.1">${esc(S.me.pseudo)}</div><div class="small"><span class="elo">${S.me.elo}</span> Elo</div></div><button class="btn sm" id="logoutBtn" style="margin-left:8px">Quitter</button>`;
  $('logoutBtn').onclick = () => logout('');
  hydrateAvatars();
}
function renderSide() {
  const side = $('side'); const g = S.game;
  if (g && !g.over) { renderGamePanel(side); return; }
  const tabs = [['play', 'Jouer'], ['friend', 'Amis'], ['hist', 'Historique'], ['rank', 'Classement']];
  let body = '';
  if (S.tab === 'play') {
    const me = S.me || { elo: 1000, games: 0, wins: 0, losses: 0, draws: 0, rank: '-' };
    body = `<div class="card"><h3>Ton niveau</h3><div class="big">${me.elo} <span class="muted small" style="font-weight:400">Elo · rang #${me.rank ?? '-'}</span></div>
      <div class="stats"><div><b>${me.games}</b><span>Parties</span></div><div><b class="pos">${me.wins}</b><span>Victoires</span></div><div><b>${me.draws}</b><span>Nulles</span></div><div><b class="neg">${me.losses}</b><span>Défaites</span></div></div></div>
      <div class="card"><h3>Partie rapide · 10 min</h3>${S.queue
        ? `<div class="spin"></div><div style="text-align:center">Recherche d'un adversaire…<div class="muted small">Écart Elo accepté : ±${S.queue.range} · ${S.queue.waited}s</div></div><button class="btn danger" style="width:100%;margin-top:14px" id="qLeave">Annuler</button>`
        : `<div class="muted small" style="margin-bottom:12px">Tu es associé à un joueur de ton niveau. Cadence 10+0, classée.</div><button class="btn primary" style="width:100%" id="qJoin" ${S.connected ? '' : 'disabled'}>Trouver une partie</button>`}</div>
      <div class="muted small" style="text-align:center">${S.online ? `${S.online.n} joueur${S.online.n > 1 ? 's' : ''} en ligne · ${S.online.games} partie${S.online.games > 1 ? 's' : ''} en cours` : ''}</div>`;
  } else if (S.tab === 'friend') {
    body = `<div class="card"><h3>Défier un ami</h3><div class="row"><input class="inp" id="fPseudo" placeholder="Pseudo de ton ami" maxlength="16"><button class="btn primary" style="padding:10px 16px" id="fGo" ${S.connected ? '' : 'disabled'}>Défier</button></div>
      <div class="muted small" style="margin-top:10px">Ton ami doit avoir la page d'échecs ouverte (via le launcher). La partie est classée, 10 min.</div>
      ${S.outgoing ? `<div class="row" style="margin-top:12px;justify-content:space-between"><span>⏳ En attente de <b>${esc(S.outgoing)}</b>…</span><button class="btn sm danger" id="fCancel">Annuler</button></div>` : ''}</div>
      <div class="card"><h3>Défis reçus</h3>${S.incoming.length ? S.incoming.map((c) => `<div class="row" style="justify-content:space-between;margin-bottom:8px"><span>${esc(c.from)} <span class="muted small">(${c.elo})</span></span><span class="row"><button class="btn sm primary" style="padding:5px 10px" data-acc="${esc(c.from)}">Accepter</button><button class="btn sm" data-dec="${esc(c.from)}">Refuser</button></span></div>`).join('') : '<div class="muted small">Aucun défi pour le moment.</div>'}</div>`;
  } else if (S.tab === 'hist') {
    const who = S.histWho || (S.me && S.me.pseudo) || '';
    body = `<div class="small muted" style="margin-bottom:8px">Parties de <b style="color:var(--text)">${esc(who)}</b>${who !== (S.me && S.me.pseudo) ? ' · <a class="who" id="histMe" style="color:var(--accent)">voir les miennes</a>' : ''}</div>` +
      (S.hist === null ? '<div class="spin"></div>' : S.hist.length === 0 ? '<div class="muted">Aucune partie jouée pour l\'instant.</div>' :
        `<table><tr><th></th><th>Adversaire</th><th class="n">Elo</th><th class="n">Coups</th><th class="n">Date</th></tr>${S.hist.map((r) => `<tr><td><span class="tag ${r.outcome}">${{ w: 'V', l: 'D', d: 'N' }[r.outcome]}</span></td><td><a class="who" data-who="${esc(r.opponent)}">${esc(r.opponent)}</a> <span class="muted small">${r.opp_elo}</span></td><td class="n ${r.delta >= 0 ? 'pos' : 'neg'}">${r.delta >= 0 ? '+' : ''}${r.delta}</td><td class="n">${r.moves}</td><td class="n muted small">${new Date(r.created_at).toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit' })}</td></tr>`).join('')}</table>`);
  } else {
    body = S.lb === null ? '<div class="spin"></div>' : S.lb.length === 0 ? '<div class="muted">Personne n\'est encore classé. Sois le premier !</div>' :
      `<table><tr><th>#</th><th>Joueur</th><th class="n">Elo</th><th class="n">V/N/D</th></tr>${S.lb.map((r, i) => `<tr class="${S.me && r.pseudo.toLowerCase() === S.me.pseudo.toLowerCase() ? 'me' : ''}"><td>${i + 1}</td><td><a class="who" data-who="${esc(r.pseudo)}">${esc(r.pseudo)}</a></td><td class="n"><b>${r.elo}</b></td><td class="n muted small">${r.wins}/${r.draws}/${r.losses}</td></tr>`).join('')}</table>`;
  }
  const keep = S.tab === 'friend' && document.activeElement && document.activeElement.id === 'fPseudo' ? document.activeElement.value : null;
  side.innerHTML = `<div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div class="pane">${body}</div>`;
  if (keep !== null) { const i = $('fPseudo'); i.value = keep; i.focus(); }
  side.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; if (S.tab === 'rank') send({ t: 'leaderboard' }); if (S.tab === 'hist') { S.hist = null; S.histWho = null; send({ t: 'history' }); } if (S.tab === 'play') send({ t: 'me' }); renderSide(); });
  const q = (id) => $(id);
  if (q('qJoin')) q('qJoin').onclick = () => { send({ t: 'queue_join' }); beep(500, 0.06); };
  if (q('qLeave')) q('qLeave').onclick = () => send({ t: 'queue_leave' });
  if (q('fGo')) { const go = () => { const v = q('fPseudo').value.trim(); if (v) send({ t: 'challenge', to: v }); }; q('fGo').onclick = go; q('fPseudo').onkeydown = (e) => { if (e.key === 'Enter') go(); }; }
  if (q('fCancel')) q('fCancel').onclick = () => send({ t: 'challenge_cancel' });
  side.querySelectorAll('[data-acc]').forEach((b) => b.onclick = () => send({ t: 'challenge_accept', from: b.dataset.acc }));
  side.querySelectorAll('[data-dec]').forEach((b) => b.onclick = () => { send({ t: 'challenge_decline', from: b.dataset.dec }); S.incoming = S.incoming.filter((c) => c.from !== b.dataset.dec); renderBanner(); renderSide(); });
  side.querySelectorAll('[data-who]').forEach((a) => a.onclick = () => { S.tab = 'hist'; S.hist = null; S.histWho = a.dataset.who; send({ t: 'history', pseudo: a.dataset.who }); renderSide(); });
  if (q('histMe')) q('histMe').onclick = () => { S.hist = null; S.histWho = null; send({ t: 'history' }); renderSide(); };
}
let resignArmed = 0;
function renderGamePanel(side) {
  const g = S.game; const sans = g.sans || [];
  let rows = '';
  for (let i = 0; i < sans.length; i += 2) rows += `<span class="no">${i / 2 + 1}.</span><span class="m ${i === sans.length - 1 ? 'cur' : ''}">${esc(sans[i])}</span><span class="m ${i + 1 === sans.length - 1 ? 'cur' : ''}">${sans[i + 1] ? esc(sans[i + 1]) : ''}</span>`;
  side.innerHTML = `<div class="tabs"><button class="on" style="cursor:default">Partie en cours</button></div><div class="pane">
    <div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><b>${esc(g.white.pseudo)}</b><span class="muted small">contre</span><b>${esc(g.black.pseudo)}</b></div><div class="muted small" style="text-align:center;margin-top:4px">Partie rapide 10+0 · classée</div></div>
    ${S.drawIn ? `<div class="card" style="border-color:var(--warn)"><div style="margin-bottom:10px">Ton adversaire propose la nulle.</div><div class="row"><button class="btn sm primary" id="drAcc">Accepter</button><button class="btn sm" id="drDec">Refuser</button></div></div>` : ''}
    <div class="card" style="max-height:290px;overflow:auto" id="movesCard"><h3>Coups</h3>${sans.length ? `<div class="moves">${rows}</div>` : '<div class="muted small">Aucun coup joué.</div>'}</div>
    <div class="row" style="flex-wrap:wrap"><button class="btn" id="flipBtn">⇅ Retourner</button><button class="btn" id="drawBtn" ${(g.plies < 2 || S.drawOut) ? 'disabled style="opacity:.5"' : ''}>${S.drawOut ? 'Nulle proposée…' : '½ Proposer nulle'}</button><button class="btn danger" id="resBtn">${g.plies < 2 ? 'Annuler la partie' : 'Abandonner'}</button></div></div>`;
  const mc = $('movesCard'); if (mc) mc.scrollTop = mc.scrollHeight;
  $('flipBtn').onclick = () => { S.flip = !S.flip; renderBoard(); renderBars(); };
  $('drawBtn').onclick = () => send({ t: 'draw_offer' });
  if ($('drAcc')) { $('drAcc').onclick = () => send({ t: 'draw_accept' }); $('drDec').onclick = () => send({ t: 'draw_decline' }); }
  $('resBtn').onclick = () => { if (Date.now() - resignArmed < 3000) { send({ t: 'resign' }); resignArmed = 0; } else { resignArmed = Date.now(); $('resBtn').textContent = 'Confirmer ?'; setTimeout(() => { if ($('resBtn') && Date.now() - resignArmed >= 2900) $('resBtn').textContent = g.plies < 2 ? 'Annuler la partie' : 'Abandonner'; }, 3000); } };
}
function renderBanner() {
  let b = document.getElementById('banner'); if (b) b.remove();
  if (!S.incoming.length || (S.game && !S.game.over)) return;
  const c = S.incoming[S.incoming.length - 1];
  b = document.createElement('div'); b.className = 'banner'; b.id = 'banner';
  b.innerHTML = `<span>⚔️ <b>${esc(c.from)}</b> (${c.elo}) te défie !</span><button class="btn sm primary" id="bAcc" style="padding:6px 12px">Accepter</button><button class="btn sm" id="bDec">Refuser</button>`;
  document.body.appendChild(b);
  $('bAcc').onclick = () => send({ t: 'challenge_accept', from: c.from });
  $('bDec').onclick = () => { send({ t: 'challenge_decline', from: c.from }); S.incoming = S.incoming.filter((x) => x.from !== c.from); renderBanner(); renderSide(); };
}
let toastT = 0;
function toast(msg) { const old = document.querySelector('.toast'); if (old) old.remove(); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 3500); }
function renderAll() { renderBoard(); renderBars(); renderSide(); }

// ------------------------------------------------------------ démarrage
function start() {
  $('loginView').classList.add('hidden'); $('mainView').classList.remove('hidden');
  S.chess = new Chess(); S.game = null; S.retry = 0; renderAll(); connect();
}
(function init() {
  // 1) connexion automatique depuis le launcher : #u=pseudo&t=jeton
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (h.get('u') && h.get('t') && tokenValid(h.get('t'))) { saveSession({ pseudo: h.get('u'), token: h.get('t') }); }
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  // 2) sinon, session mémorisée
  if (!S.session) { try { const s = JSON.parse(localStorage.getItem('sc_session') || 'null'); if (s && tokenValid(s.token)) S.session = s; } catch (e) { /* ok */ } }
  if (S.session) start(); else showLogin('');
})();
window.__S = S; // pour les tests
import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/dist/esm/chess.js';
const CFG = window.CHESS_CONFIG;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
const glyph = (t, c) => `<span class="pc ${c}">${GLYPH[t]}\uFE0E</span>`;

// ------------------------------------------------------------ état
const S = {
  me: null, session: null, ws: null, game: null, chess: new Chess(), sel: null, legal: [], drag: null,
  flip: false, tab: 'play', queue: null, incoming: [], outgoing: null, online: null,
  lb: null, hist: null, histWho: null, pendingMove: false, retry: 0, sound: true, drawIn: false, drawOut: false, connected: false,
};
try { S.sound = localStorage.getItem('sc_sound') !== '0'; } catch (e) { /* ok */ }

// ------------------------------------------------------------ thème & son
function setTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('sc_theme', t); } catch (e) { /* ok */ } document.querySelectorAll('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.th === t)); }
try { setTheme(localStorage.getItem('sc_theme') || 'sov'); } catch (e) { setTheme('sov'); }
document.querySelectorAll('#themeSeg button').forEach((b) => b.onclick = () => setTheme(b.dataset.th));
$('soundBtn').textContent = S.sound ? '🔊' : '🔇';
$('soundBtn').onclick = () => { S.sound = !S.sound; $('soundBtn').textContent = S.sound ? '🔊' : '🔇'; try { localStorage.setItem('sc_sound', S.sound ? '1' : '0'); } catch (e) { /* ok */ } };
let actx = null;
function beep(freq, dur = 0.08, vol = 0.08, type = 'sine') {
  if (!S.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
  } catch (e) { /* ok */ }
}
const sMove = () => beep(320, 0.07, 0.1, 'triangle');
const sCapture = () => { beep(220, 0.09, 0.14, 'square'); };
const sCheck = () => { beep(520, 0.12, 0.09); };
const sEnd = (win) => { beep(win ? 660 : 200, 0.25, 0.12); setTimeout(() => beep(win ? 880 : 150, 0.3, 0.12), 180); };

// ------------------------------------------------------------ comptes (Supabase, clé publique)
async function rpc(name, args) {
  const res = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.anonKey }, body: JSON.stringify(args) });
  return res.json();
}
const ERR = { bad_login: 'Pseudo ou mot de passe incorrect.', locked: 'Trop d\'essais. Réessaie dans 5 minutes.', pseudo_taken: 'Ce pseudo est déjà pris.', bad_pseudo: 'Pseudo invalide (3 à 16 caractères : lettres, chiffres, _ ou -).', bad_password: 'Mot de passe : 6 caractères minimum.' };
const avatars = new Map();
async function avatarOf(p) {
  const k = p.toLowerCase();
  if (avatars.has(k)) return avatars.get(k);
  avatars.set(k, null);
  try { const r = await rpc('acct_get_avatar', { p_pseudo: p }); if (r && r.ok && r.img) avatars.set(k, 'data:image/jpeg;base64,' + r.img); } catch (e) { /* ok */ }
  return avatars.get(k);
}
const avatarHtml = (p) => `<div class="avatar" data-p="${esc(p)}">${esc(p[0] || '?').toUpperCase()}</div>`;
function hydrateAvatars() {
  document.querySelectorAll('.avatar[data-p]').forEach(async (el) => {
    const img = await avatarOf(el.dataset.p);
    if (img) { el.style.backgroundImage = `url(${img})`; el.textContent = ''; }
  });
}

// ------------------------------------------------------------ session
function tokenValid(t) { const e = parseInt(String(t || '').split('.')[0], 10); return e && e > Date.now() / 1000 + 60; }
function saveSession(s) { S.session = s; try { localStorage.setItem('sc_session', JSON.stringify(s)); } catch (e) { /* ok */ } }
function logout(msg) {
  S.session = null; S.me = null; try { localStorage.removeItem('sc_session'); } catch (e) { /* ok */ }
  if (S.ws) { S.ws.onclose = null; try { S.ws.close(); } catch (e) { /* ok */ } S.ws = null; }
  S.game = null; S.connected = false;
  showLogin(msg);
}
function showLogin(msg) {
  $('mainView').classList.add('hidden'); $('loginView').classList.remove('hidden'); $('meChip').classList.add('hidden');
  $('lerr').textContent = msg || ''; setStatus(false, 'Hors ligne');
}
let registerMode = false;
$('lswitch').onclick = (e) => { e.preventDefault(); registerMode = !registerMode; $('lbtn').textContent = registerMode ? 'Créer mon compte' : 'Se connecter'; $('lswitch').textContent = registerMode ? 'J\'ai déjà un compte' : 'Pas de compte ? En créer un'; $('lpass').autocomplete = registerMode ? 'new-password' : 'current-password'; };
$('loginForm').onsubmit = async (e) => {
  e.preventDefault(); $('lerr').textContent = ''; $('lbtn').disabled = true;
  try {
    const r = await rpc(registerMode ? 'acct_register' : 'acct_login', { p_pseudo: $('lpseudo').value.trim(), p_pass: $('lpass').value });
    if (!r || !r.ok) $('lerr').textContent = ERR[r && r.error] || 'Erreur du serveur de comptes.';
    else { $('lpass').value = ''; saveSession({ pseudo: r.pseudo, token: r.token }); start(); }
  } catch (err) { $('lerr').textContent = 'Impossible de joindre le serveur de comptes.'; }
  $('lbtn').disabled = false;
};

// ------------------------------------------------------------ réseau
function setStatus(on, txt) { $('dotc').classList.toggle('on', on); $('statusTxt').textContent = txt; }
function send(o) { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(o)); }
function connect() {
  if (!S.session) return;
  setStatus(false, S.retry ? 'Connexion au serveur… (il se réveille, jusqu\'à 1 min)' : 'Connexion…');
  const ws = new WebSocket(CFG.wsUrl); S.ws = ws;
  ws.onopen = () => ws.send(JSON.stringify({ t: 'auth', pseudo: S.session.pseudo, token: S.session.token }));
  ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } handle(m); };
  ws.onclose = () => {
    if (S.ws !== ws) return;
    S.connected = false; S.queue = null; setStatus(false, 'Reconnexion…');
    S.retry++; setTimeout(() => { if (S.session && S.ws === ws) connect(); }, Math.min(1000 * S.retry, 5000));
    renderSide();
  };
  ws.onerror = () => { /* onclose gère la suite */ };
}
setInterval(() => send({ t: 'ping' }), 20000);

function handle(m) {
  switch (m.t) {
    case 'auth_ok': S.me = m.me; S.connected = true; S.retry = 0; setStatus(true, 'En ligne'); renderChip(); $('loginView').classList.add('hidden'); $('mainView').classList.remove('hidden'); renderAll(); if (S.tab === 'rank') send({ t: 'leaderboard' }); break;
    case 'auth_fail': logout(m.error); break;
    case 'replaced': S.session = null; if (S.ws) { S.ws.onclose = null; } toast('Connecté ailleurs : cette page est déconnectée.'); setStatus(false, 'Connecté ailleurs'); break;
    case 'me': S.me = m.me; renderChip(); renderSide(); break;
    case 'online': S.online = m; if (!S.game || S.game.over) renderSide(); break;
    case 'queue': S.queue = m.state === 'searching' ? m : null; renderSide(); break;
    case 'game': startGame(m); break;
    case 'move': onMove(m); break;
    case 'illegal': if (S.game) { S.chess.load(m.fen); S.pendingMove = false; S.sel = null; S.legal = []; renderBoard(); } toast(m.error); break;
    case 'over': onOver(m); break;
    case 'draw_offer': S.drawIn = true; renderSide(); beep(500, 0.1); break;
    case 'draw_sent': S.drawOut = true; renderSide(); break;
    case 'draw_declined': S.drawIn = false; if (S.drawOut) toast('Nulle refusée.'); S.drawOut = false; renderSide(); break;
    case 'challenge_in': S.incoming = S.incoming.filter((c) => c.from !== m.from).concat([m]); beep(600, 0.1); beep(760, 0.12); renderBanner(); renderSide(); break;
    case 'challenge_cancel': S.incoming = S.incoming.filter((c) => c.from !== m.from); renderBanner(); renderSide(); break;
    case 'challenge_sent': S.outgoing = m.to; renderSide(); break;
    case 'challenge_end': S.outgoing = null; if (m.why && m.to) toast(`Défi à ${m.to} : ${m.why}.`); renderSide(); break;
    case 'leaderboard': S.lb = m.rows; if (S.tab === 'rank') renderSide(); break;
    case 'history': S.hist = m.rows; S.histWho = m.pseudo; if (S.tab === 'hist') renderSide(); break;
    case 'error': toast(m.error); break;
    default: break;
  }
}

// ------------------------------------------------------------ partie
function startGame(m) {
  S.chess.load(m.fen);
  S.game = { ...m, over: null, sans: m.moves || [], clocksAt: Date.now() };
  S.flip = m.color === 'b'; S.sel = null; S.legal = []; S.queue = null; S.outgoing = null; S.incoming = []; S.pendingMove = false;
  S.drawIn = !!m.drawOffer && m.drawOffer !== m.color; S.drawOut = !!m.drawOffer && m.drawOffer === m.color;
  $('overlay').innerHTML = ''; renderBanner(); renderAll(); sMove();
}
function onMove(m) {
  const g = S.game; if (!g || g.id !== m.id) return;
  const mine = (m.plies % 2 === 1 ? 'w' : 'b') === g.color;
  if (S.chess.fen() !== m.fen) S.chess.load(m.fen);
  g.sans = (g.sans || []).slice(0, m.plies - 1).concat([m.san]);
  g.last = { from: m.from, to: m.to }; g.clocks = m.clocks; g.clocksAt = Date.now(); g.turn = m.turn; g.plies = m.plies;
  S.pendingMove = false; S.sel = null; S.legal = []; S.drawIn = false; S.drawOut = false;
  if (/x/.test(m.san)) sCapture(); else sMove();
  if (/[+#]/.test(m.san)) sCheck();
  renderBoard(); renderBars(); renderSide();
}
function onOver(m) {
  const g = S.game; if (!g || g.id !== m.id) return;
  g.over = m; S.drawIn = S.drawOut = false; S.sel = null; S.legal = [];
  if (m.fen && S.chess.fen() !== m.fen) S.chess.load(m.fen);
  if (!m.aborted && typeof m.elo === 'number' && S.me) { S.me.elo = m.elo; renderChip(); send({ t: 'me' }); }
  renderAll(); showResult(m);
}
function showResult(m) {
  const g = S.game; const mineW = g.color === 'w';
  let title, cls;
  if (m.aborted) { title = 'Partie annulée'; cls = ''; }
  else if (m.result === '1/2-1/2') { title = 'Match nul'; cls = 'warn'; }
  else if ((m.result === '1-0') === mineW) { title = 'Victoire !'; cls = 'pos'; sEnd(true); }
  else { title = 'Défaite'; cls = 'neg'; sEnd(false); }
  const d = m.delta || 0;
  $('overlay').innerHTML = `<div class="modal"><div class="box"><h2 class="${cls}">${title}</h2><div class="muted">${esc(m.reason)}</div>
    ${m.aborted ? '<div class="muted small" style="margin-top:12px">Aucun point Elo gagné ni perdu.</div>' : `<div class="delta ${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '+' : ''}${d} Elo</div><div class="muted">Nouvel Elo : <b style="color:var(--text)">${m.elo}</b></div>${m.saved === false ? '<div class="small neg" style="margin-top:8px">Impossible d\'enregistrer la partie (base indisponible).</div>' : ''}`}
    <div class="row" style="margin-top:20px;justify-content:center"><button class="btn primary" id="again">Rejouer</button><button class="btn" id="closeR">Fermer</button></div></div></div>`;
  $('again').onclick = () => { $('overlay').innerHTML = ''; send({ t: 'queue_join' }); };
  $('closeR').onclick = () => { $('overlay').innerHTML = ''; };
}

// ------------------------------------------------------------ plateau
const files = 'abcdefgh';
function sqName(c, r) { return files[c] + (8 - r); } // c,r = colonne/ligne en FEN (r=0 en haut = rang 8)
function myTurn() { const g = S.game; return g && !g.over && S.chess.turn() === g.color && (g.plies || 0) >= 0; }
function renderBoard() {
  const b = $('board'); const g = S.game;
  const brd = S.chess.board();
  const last = g && g.last ? [g.last.from, g.last.to] : [];
  let chk = null;
  if (S.chess.inCheck()) { const t = S.chess.turn(); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const p = brd[r][c]; if (p && p.type === 'k' && p.color === t) chk = sqName(c, r); } }
  let html = '';
  for (let i = 0; i < 64; i++) {
    let r = Math.floor(i / 8), c = i % 8;
    if (S.flip) { r = 7 - r; c = 7 - c; }
    const n = sqName(c, r), p = brd[r][c];
    const light = (r + c) % 2 === 0;
    const legalT = S.legal.find((m) => m.to === n);
    const cls = ['sq', light ? 'l' : 'd', last.includes(n) ? 'hl' : '', S.sel === n ? 'sel' : '', chk === n ? 'chk' : ''].join(' ');
    const dragging = S.drag && S.drag.moved && S.drag.from === n;
    html += `<div class="${cls}" data-sq="${n}">${(i % 8 === 0) ? `<span class="co rk">${8 - r}</span>` : ''}${(i >= 56) ? `<span class="co f">${files[c]}</span>` : ''}${p ? `<span style="${dragging ? 'opacity:.25' : ''}">${glyph(p.type, p.color)}</span>` : ''}${legalT ? (p ? '<span class="ring"></span>' : '<span class="dot"></span>') : ''}</div>`;
  }
  b.innerHTML = html;
  const h = $('hint');
  if (!g) h.textContent = 'Lance une partie pour jouer.';
  else if (g.over) h.textContent = 'Partie terminée.';
  else if (g.plies < 2) h.textContent = (S.chess.turn() === g.color ? 'À toi de jouer ! ' : 'Ton adversaire doit jouer. ') + 'Premier coup à jouer dans les 30 s, sinon la partie est annulée.';
  else h.textContent = S.chess.turn() === g.color ? 'À toi de jouer.' : 'Ton adversaire réfléchit…';
}
$('board').addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.sq'); if (!el) return;
  const sq = el.dataset.sq; const g = S.game;
  if (!g || g.over || S.pendingMove) return;
  if (S.sel && S.legal.some((m) => m.to === sq)) { tryMove(S.sel, sq); return; }
  const p = S.chess.get(sq);
  if (p && p.color === g.color && S.chess.turn() === g.color) {
    S.sel = sq; S.legal = S.chess.moves({ square: sq, verbose: true });
    S.drag = { from: sq, moved: false, x: e.clientX, y: e.clientY, piece: p };
    renderBoard();
  } else { S.sel = null; S.legal = []; renderBoard(); }
});
document.addEventListener('pointermove', (e) => {
  const d = S.drag; if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
    d.moved = true;
    const gh = document.createElement('div'); gh.className = 'ghost'; gh.id = 'ghost'; gh.innerHTML = glyph(d.piece.type, d.piece.color);
    const sz = $('board').getBoundingClientRect().width / 8; gh.style.fontSize = sz * 0.86 + 'px';
    document.body.appendChild(gh); renderBoard();
  }
  const gh = $('ghost'); if (gh) { gh.style.left = e.clientX + 'px'; gh.style.top = e.clientY + 'px'; }
});
document.addEventListener('pointerup', (e) => {
  const d = S.drag; if (!d) return; S.drag = null;
  const gh = $('ghost'); if (gh) gh.remove();
  if (d.moved) {
    const el = document.elementFromPoint(e.clientX, e.clientY); const t = el && el.closest && el.closest('.sq');
    if (t && S.legal.some((m) => m.to === t.dataset.sq)) { tryMove(d.from, t.dataset.sq); return; }
    S.sel = null; S.legal = [];
  }
  renderBoard();
});
function tryMove(from, to) {
  const mv = S.legal.filter((m) => m.from === from && m.to === to);
  if (!mv.length) return;
  if (mv[0].promotion) { askPromotion(from, to); return; }
  commitMove(from, to, undefined);
}
function commitMove(from, to, promotion) {
  let r; try { r = S.chess.move({ from, to, promotion }); } catch (e) { r = null; }
  if (!r) return;
  S.game.last = { from, to }; S.game.turn = S.chess.turn(); S.sel = null; S.legal = []; S.pendingMove = true;
  if (/x/.test(r.san)) sCapture(); else sMove();
  renderBoard();
  send({ t: 'move', from, to, promotion });
}
function askPromotion(from, to) {
  const g = S.game; const col = g.color;
  const box = document.createElement('div'); box.className = 'promo';
  const bd = $('board').getBoundingClientRect(); const sz = bd.width / 8;
  let c = files.indexOf(to[0]); if (S.flip) c = 7 - c;
  box.style.left = bd.left + window.scrollX + c * sz + 'px'; box.style.top = bd.top + window.scrollY + (S.flip ? bd.height - sz * 4 : 0) + 'px';
  box.style.position = 'absolute';
  ['q', 'n', 'r', 'b'].forEach((t) => { const bt = document.createElement('button'); bt.innerHTML = glyph(t, col); bt.onclick = () => { box.remove(); bk.remove(); commitMove(from, to, t); }; box.appendChild(bt); });
  const bk = document.createElement('div'); bk.style.cssText = 'position:fixed;inset:0;z-index:25'; bk.onclick = () => { box.remove(); bk.remove(); S.sel = null; S.legal = []; renderBoard(); };
  document.body.appendChild(bk); document.body.appendChild(box);
}

// ------------------------------------------------------------ barres joueurs + horloges
const fmt = (ms) => { ms = Math.max(0, ms); if (ms < 20000) return (ms / 1000).toFixed(1); const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function barHtml(pseudo, elo, color, clockId) {
  return `${avatarHtml(pseudo)}<div><div class="name">${esc(pseudo)}</div><div class="pelo">${elo != null ? elo + ' Elo' : ''} ${color ? '· ' + (color === 'w' ? 'Blancs' : 'Noirs') : ''}</div></div><div class="clock" id="${clockId}">10:00</div>`;
}
function renderBars() {
  const g = S.game; const top = $('topBar'), bot = $('botBar');
  if (!g) {
    top.innerHTML = barHtml('Adversaire', null, null, 'clkTop'); bot.innerHTML = barHtml(S.me ? S.me.pseudo : '—', S.me ? S.me.elo : null, null, 'clkBot'); hydrateAvatars(); return;
  }
  const opp = g.color === 'w' ? g.black : g.white, me = g.color === 'w' ? g.white : g.black;
  top.innerHTML = barHtml(opp.pseudo, opp.elo, g.color === 'w' ? 'b' : 'w', 'clkTop');
  bot.innerHTML = barHtml(me.pseudo, me.elo, g.color, 'clkBot');
  hydrateAvatars(); tickClocks();
}
function tickClocks() {
  const g = S.game; if (!g) return;
  const now = Date.now(); const c = { ...g.clocks };
  const turn = S.chess.turn();
  const run = !g.over && (g.plies || 0) >= 2;
  if (run) c[turn] = Math.max(0, c[turn] - (now - g.clocksAt));
  const oppC = g.color === 'w' ? 'b' : 'w';
  const set = (id, col) => { const el = $(id); if (!el) return; el.textContent = fmt(c[col]); el.classList.toggle('run', run && turn === col); el.classList.toggle('low', run && turn === col && c[col] < 20000); };
  set('clkTop', oppC); set('clkBot', g.color);
}
setInterval(tickClocks, 100);

// ------------------------------------------------------------ panneau latéral
function renderChip() {
  const el = $('meChip'); if (!S.me) return;
  el.classList.remove('hidden');
  el.innerHTML = `${avatarHtml(S.me.pseudo)}<div><div style="font-weight:700;line-height:1.1">${esc(S.me.pseudo)}</div><div class="small"><span class="elo">${S.me.elo}</span> Elo</div></div><button class="btn sm" id="logoutBtn" style="margin-left:8px">Quitter</button>`;
  $('logoutBtn').onclick = () => logout('');
  hydrateAvatars();
}
function renderSide() {
  const side = $('side'); const g = S.game;
  if (g && !g.over) { renderGamePanel(side); return; }
  const tabs = [['play', 'Jouer'], ['friend', 'Amis'], ['hist', 'Historique'], ['rank', 'Classement']];
  let body = '';
  if (S.tab === 'play') {
    const me = S.me || { elo: 1000, games: 0, wins: 0, losses: 0, draws: 0, rank: '-' };
    body = `<div class="card"><h3>Ton niveau</h3><div class="big">${me.elo} <span class="muted small" style="font-weight:400">Elo · rang #${me.rank ?? '-'}</span></div>
      <div class="stats"><div><b>${me.games}</b><span>Parties</span></div><div><b class="pos">${me.wins}</b><span>Victoires</span></div><div><b>${me.draws}</b><span>Nulles</span></div><div><b class="neg">${me.losses}</b><span>Défaites</span></div></div></div>
      <div class="card"><h3>Partie rapide · 10 min</h3>${S.queue
        ? `<div class="spin"></div><div style="text-align:center">Recherche d'un adversaire…<div class="muted small">Écart Elo accepté : ±${S.queue.range} · ${S.queue.waited}s</div></div><button class="btn danger" style="width:100%;margin-top:14px" id="qLeave">Annuler</button>`
        : `<div class="muted small" style="margin-bottom:12px">Tu es associé à un joueur de ton niveau. Cadence 10+0, classée.</div><button class="btn primary" style="width:100%" id="qJoin" ${S.connected ? '' : 'disabled'}>Trouver une partie</button>`}</div>
      <div class="muted small" style="text-align:center">${S.online ? `${S.online.n} joueur${S.online.n > 1 ? 's' : ''} en ligne · ${S.online.games} partie${S.online.games > 1 ? 's' : ''} en cours` : ''}</div>`;
  } else if (S.tab === 'friend') {
    body = `<div class="card"><h3>Défier un ami</h3><div class="row"><input class="inp" id="fPseudo" placeholder="Pseudo de ton ami" maxlength="16"><button class="btn primary" style="padding:10px 16px" id="fGo" ${S.connected ? '' : 'disabled'}>Défier</button></div>
      <div class="muted small" style="margin-top:10px">Ton ami doit avoir la page d'échecs ouverte (via le launcher). La partie est classée, 10 min.</div>
      ${S.outgoing ? `<div class="row" style="margin-top:12px;justify-content:space-between"><span>⏳ En attente de <b>${esc(S.outgoing)}</b>…</span><button class="btn sm danger" id="fCancel">Annuler</button></div>` : ''}</div>
      <div class="card"><h3>Défis reçus</h3>${S.incoming.length ? S.incoming.map((c) => `<div class="row" style="justify-content:space-between;margin-bottom:8px"><span>${esc(c.from)} <span class="muted small">(${c.elo})</span></span><span class="row"><button class="btn sm primary" style="padding:5px 10px" data-acc="${esc(c.from)}">Accepter</button><button class="btn sm" data-dec="${esc(c.from)}">Refuser</button></span></div>`).join('') : '<div class="muted small">Aucun défi pour le moment.</div>'}</div>`;
  } else if (S.tab === 'hist') {
    const who = S.histWho || (S.me && S.me.pseudo) || '';
    body = `<div class="small muted" style="margin-bottom:8px">Parties de <b style="color:var(--text)">${esc(who)}</b>${who !== (S.me && S.me.pseudo) ? ' · <a class="who" id="histMe" style="color:var(--accent)">voir les miennes</a>' : ''}</div>` +
      (S.hist === null ? '<div class="spin"></div>' : S.hist.length === 0 ? '<div class="muted">Aucune partie jouée pour l\'instant.</div>' :
        `<table><tr><th></th><th>Adversaire</th><th class="n">Elo</th><th class="n">Coups</th><th class="n">Date</th></tr>${S.hist.map((r) => `<tr><td><span class="tag ${r.outcome}">${{ w: 'V', l: 'D', d: 'N' }[r.outcome]}</span></td><td><a class="who" data-who="${esc(r.opponent)}">${esc(r.opponent)}</a> <span class="muted small">${r.opp_elo}</span></td><td class="n ${r.delta >= 0 ? 'pos' : 'neg'}">${r.delta >= 0 ? '+' : ''}${r.delta}</td><td class="n">${r.moves}</td><td class="n muted small">${new Date(r.created_at).toLocaleDateString('fr-CH', { day: '2-digit', month: '2-digit' })}</td></tr>`).join('')}</table>`);
  } else {
    body = S.lb === null ? '<div class="spin"></div>' : S.lb.length === 0 ? '<div class="muted">Personne n\'est encore classé. Sois le premier !</div>' :
      `<table><tr><th>#</th><th>Joueur</th><th class="n">Elo</th><th class="n">V/N/D</th></tr>${S.lb.map((r, i) => `<tr class="${S.me && r.pseudo.toLowerCase() === S.me.pseudo.toLowerCase() ? 'me' : ''}"><td>${i + 1}</td><td><a class="who" data-who="${esc(r.pseudo)}">${esc(r.pseudo)}</a></td><td class="n"><b>${r.elo}</b></td><td class="n muted small">${r.wins}/${r.draws}/${r.losses}</td></tr>`).join('')}</table>`;
  }
  const keep = S.tab === 'friend' && document.activeElement && document.activeElement.id === 'fPseudo' ? document.activeElement.value : null;
  side.innerHTML = `<div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div class="pane">${body}</div>`;
  if (keep !== null) { const i = $('fPseudo'); i.value = keep; i.focus(); }
  side.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; if (S.tab === 'rank') send({ t: 'leaderboard' }); if (S.tab === 'hist') { S.hist = null; S.histWho = null; send({ t: 'history' }); } if (S.tab === 'play') send({ t: 'me' }); renderSide(); });
  const q = (id) => $(id);
  if (q('qJoin')) q('qJoin').onclick = () => { send({ t: 'queue_join' }); beep(500, 0.06); };
  if (q('qLeave')) q('qLeave').onclick = () => send({ t: 'queue_leave' });
  if (q('fGo')) { const go = () => { const v = q('fPseudo').value.trim(); if (v) send({ t: 'challenge', to: v }); }; q('fGo').onclick = go; q('fPseudo').onkeydown = (e) => { if (e.key === 'Enter') go(); }; }
  if (q('fCancel')) q('fCancel').onclick = () => send({ t: 'challenge_cancel' });
  side.querySelectorAll('[data-acc]').forEach((b) => b.onclick = () => send({ t: 'challenge_accept', from: b.dataset.acc }));
  side.querySelectorAll('[data-dec]').forEach((b) => b.onclick = () => { send({ t: 'challenge_decline', from: b.dataset.dec }); S.incoming = S.incoming.filter((c) => c.from !== b.dataset.dec); renderBanner(); renderSide(); });
  side.querySelectorAll('[data-who]').forEach((a) => a.onclick = () => { S.tab = 'hist'; S.hist = null; S.histWho = a.dataset.who; send({ t: 'history', pseudo: a.dataset.who }); renderSide(); });
  if (q('histMe')) q('histMe').onclick = () => { S.hist = null; S.histWho = null; send({ t: 'history' }); renderSide(); };
}
let resignArmed = 0;
function renderGamePanel(side) {
  const g = S.game; const sans = g.sans || [];
  let rows = '';
  for (let i = 0; i < sans.length; i += 2) rows += `<span class="no">${i / 2 + 1}.</span><span class="m ${i === sans.length - 1 ? 'cur' : ''}">${esc(sans[i])}</span><span class="m ${i + 1 === sans.length - 1 ? 'cur' : ''}">${sans[i + 1] ? esc(sans[i + 1]) : ''}</span>`;
  side.innerHTML = `<div class="tabs"><button class="on" style="cursor:default">Partie en cours</button></div><div class="pane">
    <div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><b>${esc(g.white.pseudo)}</b><span class="muted small">contre</span><b>${esc(g.black.pseudo)}</b></div><div class="muted small" style="text-align:center;margin-top:4px">Partie rapide 10+0 · classée</div></div>
    ${S.drawIn ? `<div class="card" style="border-color:var(--warn)"><div style="margin-bottom:10px">Ton adversaire propose la nulle.</div><div class="row"><button class="btn sm primary" id="drAcc">Accepter</button><button class="btn sm" id="drDec">Refuser</button></div></div>` : ''}
    <div class="card" style="max-height:290px;overflow:auto" id="movesCard"><h3>Coups</h3>${sans.length ? `<div class="moves">${rows}</div>` : '<div class="muted small">Aucun coup joué.</div>'}</div>
    <div class="row" style="flex-wrap:wrap"><button class="btn" id="flipBtn">⇅ Retourner</button><button class="btn" id="drawBtn" ${(g.plies < 2 || S.drawOut) ? 'disabled style="opacity:.5"' : ''}>${S.drawOut ? 'Nulle proposée…' : '½ Proposer nulle'}</button><button class="btn danger" id="resBtn">${g.plies < 2 ? 'Annuler la partie' : 'Abandonner'}</button></div></div>`;
  const mc = $('movesCard'); if (mc) mc.scrollTop = mc.scrollHeight;
  $('flipBtn').onclick = () => { S.flip = !S.flip; renderBoard(); renderBars(); };
  $('drawBtn').onclick = () => send({ t: 'draw_offer' });
  if ($('drAcc')) { $('drAcc').onclick = () => send({ t: 'draw_accept' }); $('drDec').onclick = () => send({ t: 'draw_decline' }); }
  $('resBtn').onclick = () => { if (Date.now() - resignArmed < 3000) { send({ t: 'resign' }); resignArmed = 0; } else { resignArmed = Date.now(); $('resBtn').textContent = 'Confirmer ?'; setTimeout(() => { if ($('resBtn') && Date.now() - resignArmed >= 2900) $('resBtn').textContent = g.plies < 2 ? 'Annuler la partie' : 'Abandonner'; }, 3000); } };
}
function renderBanner() {
  let b = document.getElementById('banner'); if (b) b.remove();
  if (!S.incoming.length || (S.game && !S.game.over)) return;
  const c = S.incoming[S.incoming.length - 1];
  b = document.createElement('div'); b.className = 'banner'; b.id = 'banner';
  b.innerHTML = `<span>⚔️ <b>${esc(c.from)}</b> (${c.elo}) te défie !</span><button class="btn sm primary" id="bAcc" style="padding:6px 12px">Accepter</button><button class="btn sm" id="bDec">Refuser</button>`;
  document.body.appendChild(b);
  $('bAcc').onclick = () => send({ t: 'challenge_accept', from: c.from });
  $('bDec').onclick = () => { send({ t: 'challenge_decline', from: c.from }); S.incoming = S.incoming.filter((x) => x.from !== c.from); renderBanner(); renderSide(); };
}
let toastT = 0;
function toast(msg) { const old = document.querySelector('.toast'); if (old) old.remove(); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 3500); }
function renderAll() { renderBoard(); renderBars(); renderSide(); }

// ------------------------------------------------------------ démarrage
function start() {
  $('loginView').classList.add('hidden'); $('mainView').classList.remove('hidden');
  S.chess = new Chess(); S.game = null; S.retry = 0; renderAll(); connect();
}
(function init() {
  // 1) connexion automatique depuis le launcher : #u=pseudo&t=jeton
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (h.get('u') && h.get('t') && tokenValid(h.get('t'))) { saveSession({ pseudo: h.get('u'), token: h.get('t') }); }
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  // 2) sinon, session mémorisée
  if (!S.session) { try { const s = JSON.parse(localStorage.getItem('sc_session') || 'null'); if (s && tokenValid(s.token)) S.session = s; } catch (e) { /* ok */ } }
  if (S.session) start(); else showLogin('');
})();
window.__S = S; // pour les tests
