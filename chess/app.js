import { Chess as ChessBase } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/dist/esm/chess.js';
class Chess extends ChessBase { load(f, o) { return super.load(f, Object.assign({}, o, { skipValidation: true })); } }
import { SPRITE } from './pieces.js?v=2';
const CFG = window.CHESS_CONFIG;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
document.body.insertAdjacentHTML('afterbegin', SPRITE);
const glyph = (t, c) => `<svg class="pc ${c}" viewBox="0 0 45 45"><use href="#p${c}${t}"/></svg>`;

// ------------------------------------------------------------ état
const MODES = { bullet: { ic: '🚀', n: 'Bullet', t: '1 min', c: '1+0' }, blitz: { ic: '⚡', n: 'Blitz', t: '3 min', c: '3+0' }, rapid: { ic: '⏱', n: 'Rapide', t: '10 min', c: '10+0' }, random: { ic: '🎲', n: 'Aléatoire', t: '10 min', c: '10+0' } };
const modeName = (k) => { if (k === 'bot') return '🤖 Contre l\'ordinateur'; const x = MODES[k] || MODES.rapid; return `${x.ic} ${x.n} · ${x.t}`; };
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
const getMode = () => { try { const v = localStorage.getItem('sc_mode'); return MODES[v] ? v : 'rapid'; } catch (e) { return 'rapid'; } };
const modeBtns = (cur) => `<div class="modes">${Object.keys(MODES).map((k) => `<button class="mode${k === cur ? ' on' : ''}" data-mode="${k}"><span class="mi">${MODES[k].ic}</span><b>${MODES[k].n}</b><span class="muted small">${MODES[k].t}</span></button>`).join('')}</div>`;
const S = {
  me: null, session: null, ws: null, game: null, chess: new Chess(), sel: null, legal: [], drag: null,
  flip: false, tab: 'play', queue: null, incoming: [], outgoing: null, online: null,
  lb: null, hist: null, games: null, chatP: [], chatS: [], draft: { p: '', s: '' }, histWho: null, evalOn: true, mode: getMode(), bestOn: lsGet('sc_best') === '1', engArrow: null, rev: null, botElo: Number(lsGet('sc_botelo')) || 1400, botFree: lsGet('sc_botfree') === '1', playSec: ['online', 'bot', 'train'].includes(lsGet('sc_playsec')) ? lsGet('sc_playsec') : 'online', botCol: lsGet('sc_botcol') || 'r', pre: null, marks: { sq: {}, ar: [] }, mk: null, pendingMove: false, retry: 0, sound: true, drawIn: false, drawOut: false, connected: false,
};
S.tour = null; S.tours = null; S.tourName = ''; S.tokens = null; S.bets = null; S.myBet = null; S.betAmt = 10; S.myVote = null; S.voteUntil = 0;
S.hideRx = (() => { try { return localStorage.getItem('sc_hiderx') === '1'; } catch (e) { return false; } })();
S.trEval = lsGet('sc_treval') === '1'; S.trBest = lsGet('sc_trbest') === '1';
try { S.sound = localStorage.getItem('sc_sound') !== '0'; S.evalOn = localStorage.getItem('sc_eval') !== '0'; } catch (e) { /* ok */ }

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
    if (S.game && S.game.spec) { S.game = null; S.chess = new Chess(); renderBoard(); renderBars(); }
    S.retry++; setTimeout(() => { if (S.session && S.ws === ws) connect(); }, Math.min(1000 * S.retry, 5000));
    renderSide();
  };
  ws.onerror = () => { /* onclose gère la suite */ };
}
setInterval(() => send({ t: 'ping' }), 20000);
setInterval(() => { if (S.connected && S.tab === 'watch' && !(S.game && !S.game.over)) send({ t: 'games_list' }); }, 6000);

function handle(m) {
  switch (m.t) {
    case 'auth_ok': S.me = m.me; S.connected = true; S.retry = 0; setStatus(true, 'En ligne'); renderChip(); $('loginView').classList.add('hidden'); $('mainView').classList.remove('hidden'); renderAll(); if (S.tab === 'rank') send({ t: 'leaderboard' });  botSync(); break;
    case 'bot_ok': if (S.game && S.game.bot) S.game.srvId = m.id; break;
    case 'auth_fail': logout(m.error); break;
    case 'replaced': S.session = null; if (S.ws) { S.ws.onclose = null; } toast('Connecté ailleurs : cette page est déconnectée.'); setStatus(false, 'Connecté ailleurs'); break;
    case 'me': S.me = m.me; renderChip(); renderSide(); break;
    case 'online': S.online = m; if (!S.game || S.game.over) renderSide(); break;
    case 'queue': S.queue = m.state === 'searching' ? m : null; renderSide(); break;
    case 'game': startGame(m); break;
    case 'chat': onChat(m); break;
    case 'games': S.games = m.rows; if (S.tab === 'watch' && !(S.game && !S.game.over)) renderSide(); break;
    case 'spec_start': startSpec(m); break;
    case 'react': onReact(m); break;
    case 'tokens': S.tokens = m.tokens; renderChip(); break;
    case 'bets': if (S.game && S.game.id === m.id) { S.bets = m; paintBets(); } break;
    case 'vote_ok': S.myVote = m.side; paintBets(); toast(`Vote pris : ${m.side === 'w' ? 'les Blancs' : 'les Noirs'} (+10 🪙 si tu as raison)`); break;
    case 'bet_ok': S.myBet = { side: m.side, amt: m.amt }; S.myVote = m.side; S.tokens = m.tokens; renderChip(); paintBets(); toast(`Pari pris : ${m.amt} 🪙 sur ${m.side === 'w' ? 'les Blancs' : 'les Noirs'}`); break;
    case 'bet_result': { S.tokens = m.tokens; S.myBet = null; S.myVote = null; renderChip(); const gain = m.back - m.bet + m.bonus; toast((m.refund ? (m.bet ? `Pari remboursé : ${m.back} 🪙` : 'Match nul : pas de gain') : m.bet ? (m.back > 0 ? `🎉 Pari gagné : +${gain} 🪙` : `Pari perdu : -${m.bet} 🪙`) : m.bonus ? `🎉 Bien vu ! +${m.bonus} 🪙` : 'Raté, pas de gain') + ` (total ${m.tokens})`); break; }
    case 'champ': S.champ = m.champ || ''; renderBars(); if (!S.game || S.game.over) renderSide(); break;
    case 'spec_move': onMove(m); break;
    case 'spec_over': onOver(m); break;
    case 'spec_count': if (S.game && S.game.spec && S.game.id === m.id) { S.game.specs = m.n; renderSide(); } break;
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
    case 'tour_state': { const prev = S.tour; S.tour = m.tour; if (m.tour) { if (!prev || prev.id !== m.tour.id || prev.status !== m.tour.status || prev.round !== m.tour.round) { S.playSec = 'tour'; if (!S.game || S.game.over) S.tab = 'play'; } if (prev && prev.round !== m.tour.round && m.tour.status === 'running') { const me = S.me ? S.me.pseudo : ''; const last = (m.tour.phases || []).slice(-1)[0]; if (m.tour.fmt === 'rondes') toast('🏆 Ronde ' + m.tour.round + ' : ta partie démarre !'); else if (last && last.matches.some((x) => !x.win && (x.a === me || x.b === me))) toast('🏆 Tour ' + m.tour.round + ' : ta partie démarre !'); } } else if (m.why) toast('Tournoi ' + m.why); if (!S.game || S.game.over) renderSide(); break; }
    case 'tour_list': S.tours = m.rows; if (m.mine) S.tour = m.mine; if (!S.game || S.game.over) renderSide(); break;
    case 'error': toast(m.error); break;
    default: break;
  }
}

// ------------------------------------------------------------ partie
function startGame(m) {
  S.chess.load(m.fen); S.bets = m.bets || null; S.myBet = null; S.myVote = null;
  S.game = { ...m, over: null, sans: m.moves || [], clocksAt: Date.now() };
  S.pre = null; S.marks = { sq: {}, ar: [] }; S.flip = m.color === 'b'; S.sel = null; S.legal = []; S.queue = null; S.outgoing = null; S.incoming = []; S.pendingMove = false;
  S.drawIn = !!m.drawOffer && m.drawOffer !== m.color; S.drawOut = !!m.drawOffer && m.drawOffer === m.color;
  S.chatP = m.chat || []; S.chatS = [];
  $('overlay').innerHTML = ''; renderBanner(); renderAll(); sMove();
}
function startSpec(m) {
  S.chess.load(m.fen); S.bets = m.bets || null; S.myBet = m.mybet || null; S.myVote = m.myvote || null; S.voteUntil = Date.now() + 10000; if (m.tokens != null) S.tokens = m.tokens;
  S.game = { ...m, color: 'w', spec: true, over: null, sans: m.moves || [], clocksAt: Date.now() };
  S.chatP = m.chat || []; S.chatS = m.chatS || [];
  S.pre = null; S.marks = { sq: {}, ar: [] }; S.flip = false; S.sel = null; S.legal = []; S.queue = null; S.pendingMove = false; S.drawIn = S.drawOut = false;
  $('overlay').innerHTML = ''; renderAll();
  if (betsOpen(S.game) && !S.myBet) betAsk();
  voteTick();
}
function leaveSpec() {
  send({ t: 'unspectate' }); S.game = null; S.chess = new Chess(); S.chatS = []; S.chatP = []; S.flip = false; $('overlay').innerHTML = ''; renderAll();
}
const REACTS = ['👍', '👏', '😮', '😂', '🔥', '😢', '❤️', '🤯', '🎉', '♟️'];
function onReact(m) { // emoji d'un spectateur : il flotte sur le plateau, pour les joueurs comme pour les spectateurs
  const g = S.game; if (!g || (g.id !== m.id && g.srvId !== m.id) || !REACTS.includes(m.emoji)) return;
  if (S.hideRx && !g.spec) return; // le joueur a masqué les emojis
  const w = document.querySelector('.bwrap'); if (!w) return;
  const el = document.createElement('div'); el.className = 'rx'; el.style.left = 8 + Math.random() * 78 + '%';
  el.innerHTML = `<span>${m.emoji}</span><small>${esc(m.from)}</small>`; w.appendChild(el); setTimeout(() => el.remove(), 3200);
}
function onChat(m) {
  const g = S.game; if (!g || g.id !== m.id) return;
  const list = m.scope === 'p' ? S.chatP : S.chatS; list.push(m); if (list.length > 100) list.shift();
  fillChat(m.scope);
  if (S.me && m.from !== S.me.pseudo) beep(700, 0.04, 0.05);
}
function onMove(m) {
  const g = S.game; if (!g || g.id !== m.id) return;
  const mine = !g.spec && (m.plies % 2 === 1 ? 'w' : 'b') === g.color;
  if (g.spec) g.prevFen = S.chess.fen();
  const same = S.chess.fen() === m.fen;
  if (!same) { S.chess.load(m.fen); if (!mine) S.anim = mkAnim(m.from, m.to); }
  g.sans = (g.sans || []).slice(0, m.plies - 1).concat([m.san]);
  g.last = { from: m.from, to: m.to }; g.clocks = m.clocks; g.clocksAt = Date.now(); g.turn = m.turn; g.plies = m.plies;
  S.pendingMove = false; S.sel = null; S.legal = []; S.drawIn = false; S.drawOut = false;
  if (/x/.test(m.san)) sCapture(); else sMove();
  if (/[+#]/.test(m.san)) sCheck();
  if (mine && same) updateHint(); else renderBoard();
  renderBars(); renderSide();
  if (!mine && !g.spec) { clearMarks(); if (S.pre) firePre(); }
}
function onOver(m) {
  const g = S.game; if (!g || g.id !== m.id) return;
  if (g.spec) {
    g.over = m; if (m.fen && S.chess.fen() !== m.fen) S.chess.load(m.fen);
    const who = m.aborted ? 'Partie annulée' : m.result === '1/2-1/2' ? 'Match nul' : m.result === '1-0' ? 'Victoire des Blancs' : 'Victoire des Noirs';
    renderAll(); sEnd(true);
    $('overlay').innerHTML = `<div class="modal"><div class="box"><h2>${who}</h2><div class="muted">${esc(m.reason || '')}</div><div class="row" style="margin-top:20px;justify-content:center"><button class="btn primary" id="specBack">Retour</button><button class="btn" id="rvBtn">📊 Bilan</button></div></div></div>`;
    $('rvBtn').onclick = () => { $('overlay').innerHTML = ''; startReview(g); };
    $('specBack').onclick = () => { $('overlay').innerHTML = ''; leaveSpec(); };
    return;
  }
  g.over = m; S.drawIn = S.drawOut = false; S.sel = null; S.legal = []; S.pre = null;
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
    <div class="row" style="margin-top:20px;justify-content:center;flex-wrap:wrap"><button class="btn primary" id="again">Rejouer</button><button class="btn" id="rvBtn">📊 Bilan</button><button class="btn" id="closeR">Fermer</button></div></div></div>`;
  $('rvBtn').onclick = () => { $('overlay').innerHTML = ''; startReview(g); };
  $('again').onclick = () => { $('overlay').innerHTML = ''; send({ t: 'queue_join', mode: S.mode }); };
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
  const bdg = badgeInfo(); let html = '';
  for (let i = 0; i < 64; i++) {
    let r = Math.floor(i / 8), c = i % 8;
    if (S.flip) { r = 7 - r; c = 7 - c; }
    const n = sqName(c, r), p = brd[r][c];
    const light = (r + c) % 2 === 0;
    const legalT = S.legal.find((m) => m.to === n);
    const cls = ['sq', light ? 'l' : 'd', last.includes(n) ? 'hl' : '', S.sel === n ? 'sel' : '', chk === n ? 'chk' : '', S.pre && (S.pre.from === n || S.pre.to === n) ? 'pre' : ''].join(' ');
    const dragging = S.drag && S.drag.moved && S.drag.from === n;
    html += `<div class="${cls}" data-sq="${n}">${(i % 8 === 0) ? `<span class="co rk">${8 - r}</span>` : ''}${(i >= 56) ? `<span class="co f">${files[c]}</span>` : ''}${p ? `<span class="pw" style="${dragging ? 'opacity:.25' : ''}">${glyph(p.type, p.color)}</span>` : ''}${legalT ? (p ? '<span class="ring"></span>' : '<span class="dot"></span>') : ''}${bdg && bdg.to === n && RV_CLS[bdg.cls] ? `<span class="mb" title="${RV_CLS[bdg.cls].n}" style="background:${RV_CLS[bdg.cls].col}">${RV_CLS[bdg.cls].sym}</span>` : ''}</div>`;
  }
  b.innerHTML = html;
  if (S.anim) { const an = S.anim; S.anim = null; flyPiece(an.from, an.to); if (an.rook) flyPiece(an.rook.from, an.rook.to); }
  renderMarks();
  updateHint();
  evUpdate();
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
  if (!g) h.textContent = 'Lance une partie pour jouer, ou regarde une partie en direct.';
  else if (g.bot && !g.over) h.textContent = S.chess.turn() === g.color ? 'À toi de jouer.' : '🤖 L\'ordinateur réfléchit…';
  else if (g.spec) h.textContent = g.over ? 'Partie terminée.' : 'Tu regardes la partie en direct.';
  else if (g.over) h.textContent = 'Partie terminée.';
  else if (g.plies < 2) h.textContent = (S.chess.turn() === g.color ? 'À toi de jouer ! ' : 'Ton adversaire doit jouer. ') + 'Premier coup à jouer dans les 30 s, sinon la partie est annulée.';
  else h.textContent = S.chess.turn() === g.color ? 'À toi de jouer.' : 'Ton adversaire réfléchit…';
}
$('board').addEventListener('contextmenu', (e) => e.preventDefault());
const MK_COL = { e: '#12a37a', g: '#15781b', r: '#c62828', y: '#e6a100', b: '#1565c0' };
const mkColor = (e) => (e.shiftKey ? 'r' : e.ctrlKey ? 'y' : e.altKey ? 'b' : 'g');
function clearMarks() { if (Object.keys(S.marks.sq).length || S.marks.ar.length) { S.marks = { sq: {}, ar: [] }; renderMarks(); } }
function renderMarks() {
  const svg = $('marks'); if (!svg) return;
  const ctr = (n) => { const c = files.indexOf(n[0]), r = Number(n[1]); return S.flip ? [7 - c + 0.5, r - 1 + 0.5] : [c + 0.5, 8 - r + 0.5]; };
  let h = '';
  for (const n of Object.keys(S.marks.sq)) { const [x, y] = ctr(n); h += `<rect x="${x - 0.5}" y="${y - 0.5}" width="1" height="1" fill="${MK_COL[S.marks.sq[n]]}" opacity=".5"/>`; }
  for (const a of (S.engArrow ? [...S.marks.ar, { f: S.engArrow.f, t: S.engArrow.t, c: 'e' }] : S.marks.ar)) {
    const [x1, y1] = ctr(a.f), [x2, y2] = ctr(a.t); const dx = x2 - x1, dy = y2 - y1;
    const kn = (Math.abs(dx) === 1 && Math.abs(dy) === 2) || (Math.abs(dx) === 2 && Math.abs(dy) === 1);
    const pts = kn ? [[x1, y1], Math.abs(dx) > Math.abs(dy) ? [x2, y1] : [x1, y2], [x2, y2]] : [[x1, y1], [x2, y2]];
    const pa = pts[pts.length - 2], pe = pts[pts.length - 1]; const L = Math.hypot(pe[0] - pa[0], pe[1] - pa[1]) || 1; const ux = (pe[0] - pa[0]) / L, uy = (pe[1] - pa[1]) / L;
    const hl = 0.42, hw = 0.27; const bx = pe[0] - ux * hl, by = pe[1] - uy * hl;
    const d = pts.slice(0, -1).map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join('') + `L${bx} ${by}`;
    const col = MK_COL[a.c];
    h += `<g opacity=".82"><path d="${d}" fill="none" stroke="${col}" stroke-width=".17" stroke-linejoin="miter"/><polygon fill="${col}" points="${pe[0]},${pe[1]} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}"/></g>`;
  }
  svg.innerHTML = h;
}
function toggleMark(f, t, c) {
  if (f === t) { if (S.marks.sq[f] === c) delete S.marks.sq[f]; else S.marks.sq[f] = c; }
  else { const i = S.marks.ar.findIndex((x) => x.f === f && x.t === t); if (i >= 0) { const same = S.marks.ar[i].c === c; S.marks.ar.splice(i, 1); if (!same) S.marks.ar.push({ f, t, c }); } else S.marks.ar.push({ f, t, c }); }
  renderMarks();
}
document.addEventListener('pointerup', (e) => {
  const k = S.mk; if (!k || e.button !== 2) return; S.mk = null;
  const el = document.elementFromPoint(e.clientX, e.clientY); const t = el && el.closest && el.closest('.sq');
  if (t) toggleMark(k.from, t.dataset.sq, k.c);
});
function preMoves(sq) { // coups « pseudo-légaux » pour un pré-coup (comme si c'était à nous de jouer)
  const f = S.chess.fen().split(' '); f[1] = S.game.color; f[3] = '-';
  try { return new Chess(f.join(' ')).moves({ square: sq, verbose: true }); } catch (e) { return []; }
}
function firePre() {
  const p = S.pre; S.pre = null; const g = S.game;
  if (!p || !g || g.over || g.spec || S.chess.turn() !== g.color) { renderBoard(); return; }
  const mv = S.chess.moves({ square: p.from, verbose: true }).find((m) => m.to === p.to);
  if (!mv) { renderBoard(); return; }
  S.legal = [mv]; if (mv.promotion) askPromotion(p.from, p.to, false); else commitMove(p.from, p.to, undefined, false);
}
$('board').addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.sq'); if (!el) return;
  const sq = el.dataset.sq; const g = S.game;
  if (e.button === 2) { S.mk = { from: sq, c: mkColor(e) }; e.preventDefault(); return; }
  if (e.button !== 0) return;
  clearMarks();
  if (!g || g.over || g.spec) return;
  const myT = S.chess.turn() === g.color;
  if (S.pendingMove && myT) return;
  if (S.sel && S.legal.some((m) => m.to === sq)) { tryMove(S.sel, sq, true); return; }
  if (S.pre) { S.pre = null; }
  const p = S.chess.get(sq);
  if (p && p.color === g.color) {
    S.sel = sq; S.legal = myT ? S.chess.moves({ square: sq, verbose: true }) : preMoves(sq);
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
  if (S.game.color !== S.chess.turn()) { S.pre = { from, to }; S.sel = null; S.legal = []; S.drag = null; renderBoard(); return; }
  if (mv[0].promotion) { askPromotion(from, to, anim); return; }
  commitMove(from, to, undefined, anim);
}
function commitMove(from, to, promotion, anim) {
  let r; try { r = S.chess.move({ from, to, promotion }); } catch (e) { r = null; }
  if (!r) return;
  clearMarks(); S.pre = null;
  S.game.last = { from, to }; S.game.turn = S.chess.turn(); S.sel = null; S.legal = []; S.pendingMove = !S.game.bot; S.anim = anim ? mkAnim(from, to) : null;
  if (/x/.test(r.san)) sCapture(); else sMove();
  renderBoard();
  if (S.game.bot) botPlayed(r); else send({ t: 'move', from, to, promotion });
}
function askPromotion(from, to, anim) { // fenêtre au centre : on choisit la pièce (clic ou touche D / T / F / C)
  const g = S.game; const col = g.color; document.querySelectorAll('.promo,.promobk').forEach((e) => e.remove());
  const bk = document.createElement('div'); bk.className = 'promobk';
  const box = document.createElement('div'); box.className = 'promo';
  const close = () => { document.removeEventListener('keydown', kd); box.remove(); bk.remove(); };
  const pick = (t) => { close(); commitMove(from, to, t, anim); };
  const kd = (e) => { const k = e.key.toLowerCase(); const m = { d: 'q', q: 'q', t: 'r', r: 'r', f: 'b', b: 'b', c: 'n', n: 'n' }[k]; if (m) { e.preventDefault(); pick(m); } else if (k === 'escape') { close(); S.sel = null; S.legal = []; renderBoard(); } };
  box.innerHTML = '<div class="promot">Promotion : choisis ta pièce</div><div class="promor"></div>';
  const row = box.querySelector('.promor');
  [['q', 'Dame'], ['r', 'Tour'], ['b', 'Fou'], ['n', 'Cavalier']].forEach(([t, n]) => { const bt = document.createElement('button'); bt.title = n; bt.innerHTML = glyph(t, col) + '<span class="muted small">' + n + '</span>'; bt.onclick = () => pick(t); row.appendChild(bt); });
  bk.onclick = () => { close(); S.sel = null; S.legal = []; renderBoard(); };
  document.addEventListener('keydown', kd);
  document.body.appendChild(bk); document.body.appendChild(box);
}

// ------------------------------------------------------------ barres joueurs + horloges
const fmt = (ms) => { ms = Math.max(0, ms); if (ms < 20000) return (ms / 1000).toFixed(1); const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const ORDER = ['q', 'r', 'b', 'n', 'p'];
function captures() { // cap[c][type] = nombre de pièces de couleur c déjà prises
  const cap = { w: {}, b: {} }; const g = S.game; if (!g) return cap;
  const ch = g.startFen ? new Chess(g.startFen) : new Chess();
  for (const san of (g.sans || [])) {
    let r; try { r = ch.move(san); } catch (e) { break; }
    if (r && r.captured) { const c = r.color === 'w' ? 'b' : 'w'; cap[c][r.captured] = (cap[c][r.captured] || 0) + 1; }
  }
  return cap;
}
const CV = { q: 9, r: 5, b: 3, n: 3, p: 1 };
function capsHtml(color, cap) { // seulement les pièces prises par ce joueur ; +N pour celui qui a pris le plus de valeur
  const opp = color === 'w' ? 'b' : 'w'; const val = (set) => ORDER.reduce((s, t) => s + (set[t] || 0) * CV[t], 0);
  const diff = val(cap[opp]) - val(cap[color]);
  const pcs = ORDER.map((t) => { const n = cap[opp][t] || 0; return n ? `<span class="cs">${glyph(t, opp).repeat(n)}</span>` : ''; }).join('');
  return `<div class="caps" title="Pièces prises par ce joueur">${pcs}${diff > 0 ? `<b class="cd">+${diff}</b>` : ''}</div>`;
}
function barHtml(pseudo, elo, color, clockId, cap) {
  const caps = color && cap ? capsHtml(color, cap) : '<div class="caps"></div>';
  return `${avatarHtml(pseudo)}<div class="pinfo"><div><span class="name">${S.champ && pseudo && String(pseudo).toLowerCase() === S.champ.toLowerCase() ? '<span title="Champion du dernier tournoi">👑</span> ' : ''}${esc(pseudo)}</span> <span class="pelo">${elo != null ? elo + ' Elo' : ''} ${color ? '· ' + (color === 'w' ? 'Blancs' : 'Noirs') : ''}</span></div>${caps}</div><div class="clock" id="${clockId}">10:00</div>`;
}
const OPEN_SRC = `e4|Ouverture du pion roi
d4|Ouverture du pion dame
c4|Ouverture anglaise
Nf3|Ouverture Réti
f4|Ouverture Bird
b3|Ouverture Larsen
b4|Ouverture polonaise
g3|Ouverture du pion roi (g3)
g4|Attaque Grob
Nc3|Ouverture Dunst
e3|Ouverture Van't Kruijs
e4 e5|Jeu ouvert
e4 e5 Nf3|Ouverture du cavalier roi
e4 e5 Nf3 Nc6|Ouverture du cavalier roi
e4 e5 Nf3 Nc6 Bb5|Partie espagnole (Ruy Lopez)
e4 e5 Nf3 Nc6 Bb5 a6|Espagnole, variante Morphy
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O|Espagnole, variante Morphy
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7|Espagnole fermée
e4 e5 Nf3 Nc6 Bb5 a6 Bxc6|Espagnole, variante d'échange
e4 e5 Nf3 Nc6 Bb5 Nf6|Espagnole, défense berlinoise
e4 e5 Nf3 Nc6 Bb5 f5|Espagnole, gambit Schliemann
e4 e5 Nf3 Nc6 Bb5 Bc5|Espagnole, défense classique
e4 e5 Nf3 Nc6 Bc4|Partie italienne
e4 e5 Nf3 Nc6 Bc4 Bc5|Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 c3|Giuoco Piano, ligne principale
e4 e5 Nf3 Nc6 Bc4 Bc5 b4|Gambit Evans
e4 e5 Nf3 Nc6 Bc4 Nf6|Défense des deux cavaliers
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5|Défense des deux cavaliers, attaque Ng5
e4 e5 Nf3 Nc6 d4|Partie écossaise
e4 e5 Nf3 Nc6 d4 exd4 Nxd4|Partie écossaise
e4 e5 Nf3 Nc6 Nc3|Partie des trois cavaliers
e4 e5 Nf3 Nc6 Nc3 Nf6|Partie des quatre cavaliers
e4 e5 Nf3 Nf6|Défense Petrov
e4 e5 Nf3 d6|Défense Philidor
e4 e5 f4|Gambit du roi
e4 e5 f4 exf4|Gambit du roi accepté
e4 e5 f4 Bc5|Gambit du roi refusé
e4 e5 Nc3|Partie viennoise
e4 e5 Bc4|Partie du fou
e4 e5 d4 exd4|Partie du centre
e4 c5|Défense sicilienne
e4 c5 Nf3|Défense sicilienne
e4 c5 Nf3 d6|Sicilienne, ligne ...d6
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6|Sicilienne, variante Najdorf
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6|Sicilienne, variante du Dragon
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4|Sicilienne ouverte
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6|Sicilienne, Dragon accéléré
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5|Sicilienne, variante Sveshnikov
e4 c5 Nf3 e6|Sicilienne, variante française
e4 c5 Nf3 Nc6 Bb5|Sicilienne, attaque Rossolimo
e4 c5 Nf3 d6 Bb5+|Sicilienne, variante de Moscou
e4 c5 Nc3|Sicilienne fermée
e4 c5 c3|Sicilienne, variante Alapine
e4 c5 d4 cxd4 c3|Gambit Morra
e4 e6|Défense française
e4 e6 d4 d5|Défense française
e4 e6 d4 d5 Nc3 Bb4|Française, variante Winawer
e4 e6 d4 d5 Nc3 Nf6|Française classique
e4 e6 d4 d5 e5|Française, variante d'avance
e4 e6 d4 d5 Nd2|Française, variante Tarrasch
e4 e6 d4 d5 exd5|Française, variante d'échange
e4 c6|Défense Caro-Kann
e4 c6 d4 d5|Défense Caro-Kann
e4 c6 d4 d5 e5|Caro-Kann, variante d'avance
e4 c6 d4 d5 Nc3 dxe4 Nxe4|Caro-Kann classique
e4 c6 d4 d5 exd5 cxd5 c4|Caro-Kann, attaque Panov
e4 d5|Défense scandinave
e4 d5 exd5 Qxd5|Défense scandinave
e4 d5 exd5 Nf6|Scandinave, variante moderne
e4 Nf6|Défense Alekhine
e4 d6|Défense Pirc
e4 d6 d4 Nf6 Nc3 g6|Défense Pirc
e4 g6|Défense moderne
d4 d5|Jeu fermé
d4 d5 c4|Gambit dame
d4 d5 c4 e6|Gambit dame refusé
d4 d5 c4 dxc4|Gambit dame accepté
d4 d5 c4 c6|Défense slave
d4 d5 Nf3 Nf6 Bf4|Système de Londres
d4 d5 Bf4|Système de Londres
d4 d5 Nf3 Nf6 c4 e6|Gambit dame refusé
d4 d5 e4|Contre-gambit Blackmar
d4 Nf6|Défense indienne
d4 Nf6 c4|Défenses indiennes
d4 Nf6 c4 g6|Défense est-indienne
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6|Défense est-indienne
d4 Nf6 c4 g6 Nc3 d5|Défense Grünfeld
d4 Nf6 c4 e6 Nc3 Bb4|Défense nimzo-indienne
d4 Nf6 c4 e6 Nf3 b6|Défense dame-indienne
d4 Nf6 c4 e6 g3|Ouverture catalane
d4 Nf6 c4 c5 d5|Défense Benoni
d4 Nf6 Bg5|Attaque Trompowsky
d4 Nf6 Bf4|Système de Londres
d4 f5|Défense hollandaise
d4 d6|Défense vieille-indienne
c4 e5|Anglaise, Sicilienne inversée
c4 c5|Anglaise symétrique
c4 Nf6|Anglaise, défense indienne
c4 e6|Anglaise, système français
Nf3 d5|Ouverture Réti
Nf3 d5 c4|Ouverture Réti, gambit dame
Nf3 Nf6 c4|Ouverture anglaise (Réti)
Nf3 d5 g3|Ouverture Réti, système g3
f4 d5|Ouverture Bird
f4 Nf6|Ouverture Bird
f4 e5|Gambit From`;
const OPEN_MAP = (() => { // position -> nom (gère aussi les transpositions)
  const m = new Map(); const key = (f) => f.split(' ').slice(0, 3).join(' ');
  for (const line of OPEN_SRC.split('\n')) {
    const [mv, name] = line.split('|'); if (!name) continue;
    try { const ch = new Chess(); for (const s of mv.split(' ')) ch.move(s); m.set(key(ch.fen()), name); } catch (e) { /* ligne ignorée */ }
  }
  m.key = key; return m;
})();
function openingOf(g) {
  if (!g || g.startFen || !(g.sans || []).length) return '';
  const ch = new Chess(); let name = '';
  for (const s of g.sans.slice(0, 40)) { try { ch.move(s); } catch (e) { break; } const n = OPEN_MAP.get(OPEN_MAP.key(ch.fen())); if (n) name = n; }
  return name;
}
function paintOpening() {
  let od = $('opening'); if (!od) { od = document.createElement('div'); od.id = 'opening'; od.className = 'opening'; $('botBar').after(od); }
  od.textContent = openingOf(S.game) ? '📖 ' + openingOf(S.game) : '';
}
const viewOf = (g) => (g.spec ? (S.flip ? 'b' : 'w') : g.color);
function renderBars() {
  const g = S.game; const top = $('topBar'), bot = $('botBar');
  if (!g) {
    top.innerHTML = barHtml('Adversaire', null, null, 'clkTop'); bot.innerHTML = barHtml(S.me ? S.me.pseudo : '—', S.me ? S.me.elo : null, null, 'clkBot'); hydrateAvatars(); paintOpening(); return;
  }
  const vc = viewOf(g);
  const opp = vc === 'w' ? g.black : g.white, me = vc === 'w' ? g.white : g.black;
  const cap = captures();
  top.innerHTML = barHtml(opp.pseudo, opp.elo, vc === 'w' ? 'b' : 'w', 'clkTop', cap);
  bot.innerHTML = barHtml(me.pseudo, me.elo, vc, 'clkBot', cap);
  hydrateAvatars(); tickClocks(); paintOpening();
}
function tickClocks() {
  const g = S.game; if (!g) return;
  if (g.rev) { for (const id of ['clkTop', 'clkBot']) { const el = $(id); if (el) { el.textContent = ''; el.classList.remove('run', 'low'); } } return; }
  if (g.bot && (g.spec || g.botFree)) { for (const id of ['clkTop', 'clkBot']) { const el = $(id); if (el) { el.textContent = '∞'; el.classList.remove('run', 'low'); } } return; }
  const now = Date.now(); const c = { ...g.clocks };
  const turn = S.chess.turn();
  const run = !g.over && (g.plies || 0) >= 2;
  if (run) c[turn] = Math.max(0, c[turn] - (now - g.clocksAt));
  if (g.bot && run && c[turn] <= 0) { botFinish(turn === 'w' ? '0-1' : '1-0', 'Temps écoulé'); return; }
  const vc = viewOf(g); const oppC = vc === 'w' ? 'b' : 'w';
  const set = (id, col) => { const el = $(id); if (!el) return; el.textContent = fmt(c[col]); el.classList.toggle('run', run && turn === col); el.classList.toggle('low', run && turn === col && c[col] < 20000); };
  set('clkTop', oppC); set('clkBot', vc);
}
setInterval(tickClocks, 100);

// ------------------------------------------------------------ panneau latéral
function renderChip() {
  const el = $('meChip'); if (!S.me) return;
  el.classList.remove('hidden');
  el.innerHTML = `${avatarHtml(S.me.pseudo)}<div><div style="font-weight:700;line-height:1.1">${esc(S.me.pseudo)}</div><div class="small"><span class="elo">${S.me.elo}</span> Elo${S.tokens != null ? ` · 🪙 <b>${S.tokens}</b>` : ''}</div></div><button class="btn sm" id="logoutBtn" style="margin-left:8px">Quitter</button>`;
  $('logoutBtn').onclick = () => logout('');
  hydrateAvatars();
}
function renderSide() {
  const ae = document.activeElement; const fs = ae && ae.classList && ae.classList.contains('cin') ? ae.id.slice(4) : null;
  if (fs) S.draft[fs] = ae.value;
  renderSide0();
  wireChat();
  if (fs && $('cin-' + fs)) { const i = $('cin-' + fs); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}
// ------------------------------------------------------------ discussions
const chatBox = (scope, title, canWrite) => `<div class="card chat"><h3>${title}</h3><div class="clog" id="clog-${scope}"></div>${canWrite ? `<div class="row" style="margin-top:8px"><input class="inp cin" id="cin-${scope}" maxlength="200" placeholder="Écris un message…" autocomplete="off"><button class="btn sm primary" id="cgo-${scope}" style="padding:8px 12px">Envoyer</button></div>` : '<div class="muted small" style="margin-top:6px">Lecture seule : tu ne peux pas écrire ici.</div>'}</div>`;
function fillChat(scope) {
  const el = $('clog-' + scope); if (!el) return;
  const list = scope === 'p' ? S.chatP : S.chatS;
  el.innerHTML = list.length ? list.map((c) => `<div class="cm ${S.me && c.from === S.me.pseudo ? 'me' : ''}"><b>${esc(c.from)}</b> ${esc(c.text)}</div>`).join('') : '<div class="muted small">Aucun message pour le moment.</div>';
  el.scrollTop = el.scrollHeight;
}
function sendChat(scope) {
  const i = $('cin-' + scope); if (!i) return;
  const t = i.value.trim(); if (!t) return;
  send({ t: scope === 'p' ? 'chat' : 'spec_chat', text: t }); i.value = ''; S.draft[scope] = '';
}
function wireChat() {
  for (const scope of ['p', 's']) {
    fillChat(scope);
    const i = $('cin-' + scope); if (!i) continue;
    i.value = S.draft[scope] || '';
    i.oninput = () => { S.draft[scope] = i.value; };
    i.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); sendChat(scope); } };
    $('cgo-' + scope).onclick = () => { sendChat(scope); i.focus(); };
  }
}
// ------------------------------------------------------------ barre d'avantage (réservée aux spectateurs : jamais pendant ta propre partie)
const SF_URL = 'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js';
const EV = { db: {}, lastCp: null, lastD: 0, w: null, ready: false, busy: false, want: null, cur: null, fail: false, last: '', pct: 50, label: '0.0' };
function evEngine() {
  if (EV.w || EV.fail) return;
  try {
    const blob = new Blob([`importScripts(${JSON.stringify(SF_URL)});`], { type: 'text/javascript' });
    EV.w = new Worker(URL.createObjectURL(blob));
    EV.w.onmessage = (e) => evMsg(String(e.data));
    EV.w.onerror = () => { EV.fail = true; EV.w = null; EV.ready = false; evFallback(); };
    EV.w.postMessage('uci');
  } catch (e) { EV.fail = true; evFallback(); }
}
function evMsg(l) {
  if (l === 'uciok') EV.w.postMessage('isready');
  else if (l === 'readyok') { EV.ready = true; evNext(); }
  else if (l.startsWith('info') && EV.cur) {
    const d = /depth (\d+)/.exec(l), m = /score (cp|mate) (-?\d+)/.exec(l);
    if (!m || !d || Number(d[1]) < 5) return;
    const v = Number(m[2]) * (EV.cur.turn === 'w' ? 1 : -1);
    EV.lastCp = m[1] === 'mate' ? (v > 0 ? 3000 - Math.abs(v) * 10 : -3000 + Math.abs(v) * 10) : v; EV.lastD = Number(d[1]);
    if (m[1] === 'mate') { EV.pct = v > 0 ? 100 : 0; EV.label = 'M' + Math.abs(Number(m[2])); }
    else { EV.pct = Math.max(2, Math.min(98, 100 / (1 + Math.pow(10, -v / 400)))); EV.label = (Math.abs(v) / 100).toFixed(1); }
    EV.white = v >= 0; evPaint();
  } else if (l.startsWith('bestmove')) {
    const mv = l.split(' ')[1]; const g = S.game;
    if (EV.cur && EV.lastCp !== null) { if (Object.keys(EV.db).length > 300) EV.db = {}; EV.db[EV.cur.fen] = { cp: EV.lastCp, best: mv, d: EV.lastD }; specBadgeUpdate(); }
    if (EV.cur && mv && mv !== '(none)' && evLive(g) && evWantBest(g) && !g.rev && !g.over && (g.spec || S.chess.turn() === g.color) && EV.cur.fen === S.chess.fen()) { S.engArrow = { f: mv.slice(0, 2), t: mv.slice(2, 4) }; renderMarks(); }
    EV.busy = false; evNext();
  }
}
function specBadgeUpdate() { // pastille « type de coup » pour les spectateurs, calculée avec les évaluations Stockfish des deux positions
  const g = S.game; if (!g || !g.spec || g.rev || !g.last || !g.prevFen || !g.sans || !g.sans.length) return;
  const after = S.chess.fen(); if (g.spBadge && g.spBadge.fen === after) return;
  const A = EV.db[g.prevFen]; let B = EV.db[after]; const color = S.chess.turn() === 'w' ? 'b' : 'w';
  if (S.chess.isCheckmate()) B = { cp: color === 'w' ? 3000 : -3000, best: null, d: 99 };
  if (!A || !B || A.d < 8 || B.d < 8) return;
  const san = g.sans[g.sans.length - 1]; const pr = /=([QRBN])/.exec(san);
  const e0 = color === 'w' ? A.cp : -A.cp, e1 = color === 'w' ? B.cp : -B.cp;
  const isBest = A.best === g.last.from + g.last.to + (pr ? pr[1].toLowerCase() : '') || S.chess.isCheckmate();
  const cls = rvClassify(isBest ? 0 : Math.max(0, wpct(e0) - wpct(e1)), isBest);
  g.spBadge = { fen: after, to: g.last.to, cls }; renderBoard();
}
function badgeInfo() {
  const g = S.game; if (!g) return null;
  if (g.rev && S.rev && S.rev.cls && S.rev.idx > 0) return { to: S.rev.mv[S.rev.idx - 1].to, cls: S.rev.cls[S.rev.idx - 1] };
  if (g.spec && !g.rev && g.spBadge && g.spBadge.fen === S.chess.fen()) return g.spBadge;
  return null;
}
function evNext() {
  if (!EV.w || !EV.ready || EV.busy || !EV.want) return;
  const fen = EV.want; EV.want = null; EV.cur = { fen, turn: fen.split(' ')[1] }; EV.busy = true; EV.lastCp = null; EV.lastD = 0;
  EV.w.postMessage('position fen ' + fen); EV.w.postMessage('go movetime 1000');
}
function evFallback() { // sans moteur : on compte le matériel
  const val = { p: 1, n: 3, b: 3, r: 5, q: 9 }; let d = 0;
  for (const row of S.chess.board()) for (const p of row) if (p && val[p.type]) d += (p.color === 'w' ? 1 : -1) * val[p.type];
  EV.pct = Math.max(2, Math.min(98, 100 / (1 + Math.pow(10, -d * 0.6 / 4)))); EV.label = Math.abs(d) + ' pts'; EV.white = d >= 0; evPaint();
}
const evLive = (g) => !!(g && g.spec); // jamais en entraînement : aucune aide
const evWantEval = (g) => (g.spec ? S.evalOn : S.trEval), evWantBest = (g) => (g.spec ? S.bestOn : S.trBest);
function evPaint() {
  const bar = $('evalbar'); const g = S.game; if (!bar || !evLive(g)) return;
  bar.classList.toggle('flip', S.flip);
  $('evw').style.height = EV.pct + '%';
  const t = $('evt'); t.textContent = EV.label;
  const atBottom = EV.white !== S.flip; // le texte se place du côté de celui qui a l'avantage
  t.style.top = atBottom ? 'auto' : '4px'; t.style.bottom = atBottom ? '4px' : 'auto';
  t.style.color = EV.white ? '#222' : '#eee';
}
function evUpdate() {
  const bar = $('evalbar'); if (!bar) return; const g = S.game;
  if (g && g.rev) { rvPaintBar(); return; }
  const live = evLive(g); const run = !!(live && (evWantEval(g) || evWantBest(g))); const show = !!(live && evWantEval(g));
  bar.classList.toggle('hidden', !show);
  if (!run) { EV.last = ''; if (S.engArrow) { S.engArrow = null; renderMarks(); } return; }
  if (g.over) { if (S.engArrow) { S.engArrow = null; renderMarks(); } // partie finie : résultat
    const r = g.over.result; EV.pct = r === '1-0' ? 100 : r === '0-1' ? 0 : 50; EV.label = r === '1-0' ? '1-0' : r === '0-1' ? '0-1' : '½'; EV.white = r !== '0-1'; evPaint(); return;
  }
  const fen = S.chess.fen();
  if (fen === EV.last) { evPaint(); return; }
  EV.last = fen; EV.white = EV.pct >= 50; if (S.engArrow) { S.engArrow = null; renderMarks(); }
  if (S.chess.isCheckmate()) { EV.pct = S.chess.turn() === 'w' ? 0 : 100; EV.label = '#'; EV.white = EV.pct > 50; evPaint(); return; }
  evEngine();
  if (EV.fail) { evFallback(); return; }
  EV.want = fen; if (EV.busy && EV.w) EV.w.postMessage('stop'); else evNext();
  evPaint();
}
const BET_MAX_PLIES = 4; // les paris restent ouverts pendant les 4 premiers coups
const betsOpen = (g) => !!(g && g.spec && !g.over && (g.sans || []).length < BET_MAX_PLIES);
function betHtml() { // pronostic des spectateurs : barre pour tous, bouton de mise pour les spectateurs
  const g = S.game; if (!g || g.bot) return '';
  const b = S.bets || { w: { n: 0, amt: 0 }, b: { n: 0, amt: 0 } }; const tot = b.w.n + b.b.n;
  const pw = tot ? Math.round((b.w.n * 100) / tot) : 50;
  const bar = tot ? `<div class="vbar"><i style="width:${pw}%"></i></div><div class="row" style="justify-content:space-between"><span>⚪ ${pw}%</span><span class="muted small">${tot} vote${tot > 1 ? 's' : ''} · ${b.w.amt + b.b.amt} 🪙</span><span>${100 - pw}% ⚫</span></div>` : '<div class="muted small">Personne n\'a encore voté.</div>';
  let box = '';
  if (g.spec) {
    const tk = S.tokens == null ? '…' : S.tokens; const left = Math.max(0, Math.ceil((S.voteUntil - Date.now()) / 1000));
    const betBtn = betsOpen(g) && !S.myBet ? `<button class="btn sm primary" id="betOpen" style="width:100%;margin-top:8px">🎲 Parier des jetons · 🪙 ${tk}</button>` : '';
    const nm = (sd) => (sd === 'w' ? '⚪ ' + esc(g.white.pseudo) : '⚫ ' + esc(g.black.pseudo));
    if (S.myBet) box = `<div class="small" style="margin-top:8px">Ton pari : <b>${S.myBet.amt} 🪙</b> sur ${nm(S.myBet.side)}<div class="muted small">Si tu as raison : ta mise doublée + 10 🪙</div></div>`;
    else if (S.myVote) box = `<div class="small" style="margin-top:8px">Ton vote : ${nm(S.myVote)}<div class="muted small">+10 🪙 si tu as raison</div></div>${betBtn}`;
    else if (left > 0 && !g.over) box = `<div class="muted small" style="margin:8px 0 4px">🗳️ Vote gratuit · encore <b>${left} s</b> · +10 🪙 si tu as raison</div><div class="row" style="gap:6px"><button class="btn sm primary" data-vote="w" style="flex:1">${nm('w')}</button><button class="btn sm primary" data-vote="b" style="flex:1">${nm('b')}</button></div>${betBtn}`;
    else box = `<div class="muted small" style="margin-top:8px">Vote terminé (il dure 10 s) · 🪙 ${tk} jetons</div>${betBtn}`;
  }
  return `<div class="card" style="padding:10px" id="betBar"><div class="muted small" style="margin-bottom:6px">${g.spec ? '🗳️ Qui va gagner ? (vote des spectateurs)' : '🗳️ Votes des spectateurs'}</div>${bar}${box}</div>`;
}
function betAsk(step) { // fenêtre « Voulez-vous parier ? » puis choix de la mise (au maximum tes jetons)
  const g = S.game; const ov = $('overlay');
  if (!g || !g.spec || g.over || S.myBet || !betsOpen(g)) { if (ov.querySelector('[data-bet]')) ov.innerHTML = ''; return; }
  const tk = S.tokens == null ? 0 : S.tokens;
  const close = () => { ov.innerHTML = ''; };
  if (step !== 'form') {
    ov.innerHTML = `<div class="modal" data-bet="1"><div class="box"><h2>🎲 Voulez-vous parier ?</h2><div class="muted">Tu as 🪙 <b>${tk}</b> jetons. Si tu paries, ton vote est automatique. Sinon, tu peux voter gratuitement pendant 10 s.</div><div class="row" style="margin-top:20px;justify-content:center"><button class="btn primary" id="baYes">Oui</button><button class="btn" id="baNo">Non</button></div></div></div>`;
    $('baYes').onclick = () => betAsk('form'); $('baNo').onclick = close; return;
  }
  ov.innerHTML = `<div class="modal" data-bet="1"><div class="box"><h2>🎲 Ton pari</h2><div class="muted">Tu as 🪙 <b>${tk}</b> jetons : mise ce que tu veux, jusqu'à ${tk}.</div>
    <div class="row" style="margin-top:14px;justify-content:center;gap:8px"><input class="inp" id="baAmt" type="number" min="1" max="${tk}" value="${Math.min(10, tk) || ''}" style="width:110px;text-align:center"><button class="btn sm" id="baAll">Tout (${tk})</button></div>
    <div class="row" style="margin-top:14px;justify-content:center;gap:8px"><button class="btn primary" id="baW">⚪ ${esc(g.white.pseudo)}</button><button class="btn primary" id="baB">⚫ ${esc(g.black.pseudo)}</button></div>
    <div class="row" style="margin-top:12px;justify-content:center"><button class="btn sm" id="baCancel">Annuler</button></div></div></div>`;
  $('baAll').onclick = () => { $('baAmt').value = tk; };
  $('baCancel').onclick = close;
  const go = (side) => { const amt = Math.floor(Number($('baAmt').value)); if (!(amt >= 1)) { toast('Mise invalide.'); return; } if (amt > tk) { toast('Tu n\'as pas assez de jetons.'); return; } send({ t: 'bet', side, amt }); close(); };
  $('baW').onclick = () => go('w'); $('baB').onclick = () => go('b');
}
let voteTimer = 0;
function voteTick() { // compte à rebours des 10 s de vote
  clearInterval(voteTimer);
  if (!S.game || !S.game.spec || S.myVote || S.myBet) return;
  voteTimer = setInterval(() => { paintBets(); if (Date.now() >= S.voteUntil || S.myVote || S.myBet || !S.game || !S.game.spec) clearInterval(voteTimer); }, 1000);
}
function wireBets() {
  const o = $('betOpen'); if (o) o.onclick = () => betAsk('form');
  document.querySelectorAll('[data-vote]').forEach((b) => { b.onclick = () => send({ t: 'vote', side: b.dataset.vote }); });
}
function paintBets() { const e = $('betBar'); if (e) { e.outerHTML = betHtml(); wireBets(); } }
function renderSpecPanel(side) {
  const g = S.game; const sans = g.sans || [];
  let rows = '';
  for (let i = 0; i < sans.length; i += 2) rows += `<span class="no">${i / 2 + 1}.</span><span class="m ${i === sans.length - 1 ? 'cur' : ''}">${esc(sans[i])}</span><span class="m ${i + 1 === sans.length - 1 ? 'cur' : ''}">${sans[i + 1] ? esc(sans[i + 1]) : ''}</span>`;
  side.innerHTML = `<div class="tabs"><button class="on" style="cursor:default">👁 Tu regardes · ${g.specs || 1} spectateur${(g.specs || 1) > 1 ? 's' : ''}</button></div><div class="pane">
    <div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><b>${esc(g.white.pseudo)} <span class="muted small">${g.white.elo}</span></b><span class="muted small">contre</span><b>${esc(g.black.pseudo)} <span class="muted small">${g.black.elo}</span></b></div></div>
    ${betHtml()}
    <div class="card" style="padding:10px"><div class="muted small" style="margin-bottom:6px">Réagir (tout le monde le voit) · tu peux spammer 😄</div><div class="row" style="gap:6px;flex-wrap:wrap">${REACTS.map((e) => `<button class="btn sm rxb" data-rx="${e}">${e}</button>`).join('')}</div></div>
    <div class="row acts"><button class="btn" id="flipBtn">⇅ Retourner</button><button class="btn" id="evTog">📊 Avantage : ${S.evalOn ? 'oui' : 'non'}</button><button class="btn" id="bestTog">🎯 Meilleur coup : ${S.bestOn ? 'oui' : 'non'}</button><button class="btn danger" id="specLeave">Quitter</button></div>
    <div class="card" style="max-height:140px;overflow:auto" id="movesCard"><h3>Coups</h3>${sans.length ? `<div class="moves">${rows}</div>` : '<div class="muted small">Aucun coup joué.</div>'}</div>
    ${chatBox('p', 'Discussion des joueurs', false)}
    ${chatBox('s', 'Discussion des spectateurs', true)}</div>`;
  const mc = $('movesCard'); if (mc) mc.scrollTop = mc.scrollHeight;
  $('flipBtn').onclick = () => { S.flip = !S.flip; renderBoard(); renderBars(); };
  $('specLeave').onclick = leaveSpec;
  side.querySelectorAll('[data-rx]').forEach((b) => b.onclick = () => send({ t: 'react', emoji: b.dataset.rx }));
  wireBets();
  $('bestTog').onclick = () => { S.bestOn = !S.bestOn; try { localStorage.setItem('sc_best', S.bestOn ? '1' : '0'); } catch (e) { /* ok */ } S.engArrow = null; EV.last = ''; renderMarks(); evUpdate(); renderSide(); };
  $('evTog').onclick = () => { S.evalOn = !S.evalOn; try { localStorage.setItem('sc_eval', S.evalOn ? '1' : '0'); } catch (e) { /* ok */ } EV.last = ''; evUpdate(); renderSide(); };
}
function renderSide0() {
  const side = $('side'); const g = S.game;
  if (g && g.rev) { renderReviewPanel(side); return; }
  if (g && g.spec && !g.over) { renderSpecPanel(side); return; }
  if (g && !g.over) { if (g.bot) renderBotPanel(side); else renderGamePanel(side); return; }
  const tabs = [['play', 'Jouer'], ['watch', 'Regarder'], ['friend', 'Amis'], ['hist', 'Historique'], ['rank', 'Classement']];
  let body = '';
  if (S.tab === 'play') {
    const me = S.me || { elo: 1000, games: 0, wins: 0, losses: 0, draws: 0, rank: '-' };
    const secNow = S.queue ? 'online' : S.playSec;
    body = `${S.game && S.game.over && !S.game.rev && (S.game.sans || []).length >= 2 ? '<div class="card"><h3>Partie terminée</h3><button class="btn primary" style="width:100%" id="rvOpen">📊 Bilan de la partie</button></div>' : ''}<div class="card hero"><div class="row" style="justify-content:space-between"><div><span class="big">${me.elo}</span> <span class="muted small">Elo · rang #${me.rank ?? '-'}</span></div><div class="vnd"><b class="pos">${me.wins}</b> V <b>${me.draws}</b> N <b class="neg">${me.losses}</b> D</div></div></div>
      <div class="sections">${[['online', '♟️', 'Jouer en ligne'], ['bot', '🖥️', "Jouer contre l'ordinateur"], ['train', '🧔', 'Entraînement'], ['tour', '🏆', 'Tournoi']].map(([k, ic, n]) => `<button class="${secNow === k ? 'on' : ''}" data-sec="${k}"><span class="si">${ic}</span><b>${n}</b></button>`).join('')}</div>
${secNow === 'online' ? `
      <div class="card"><h3>${modeName(S.queue ? S.queue.mode : S.mode)}</h3>${S.queue ? '' : modeBtns(S.mode)}${S.queue
        ? `<div class="spin"></div><div style="text-align:center">Recherche d'un adversaire…<div class="muted small">Écart Elo accepté : ±${S.queue.range} · ${S.queue.waited}s</div></div><button class="btn danger" style="width:100%;margin-top:14px" id="qLeave">Annuler</button>`
        : `<div class="muted small" style="margin-bottom:12px">Tu es associé à un joueur de ton niveau. Cadence ${MODES[S.mode].c}, classée.</div><button class="btn primary" style="width:100%" id="qJoin" ${S.connected ? '' : 'disabled'}>Trouver une partie</button>`}</div>` : ''}
${secNow === 'train' ? `
      <div class="card"><h3>🧔 Entraînement</h3>
        <div class="muted small" style="margin-bottom:8px">Le bot joue à ton niveau (il commence au minimum), le coach te dit à chaque coup si c'est bien ou nul et pourquoi, et ton Elo d'entraînement est mis à jour après chaque partie. Il ne change que dans ce mode.</div>
        ${(() => { const T = trainGet(); return `<div class="row" style="justify-content:space-between;margin-bottom:8px"><span>Niveau estimé</span><b>${T.n ? T.elo + ' Elo' : 'à déterminer'}</b></div>${T.n < 3 ? `<div class="muted small" style="margin-bottom:8px">Calibration : ${T.n}/3 parties</div>` : `<div class="muted small" style="margin-bottom:8px">${T.n} parties · le bot joue ~${trainOpp()} Elo</div>`}`; })()}
        <button class="btn primary" style="width:100%" id="trainGo">🎓 Commencer l'entraînement</button></div>` : ''}
${secNow === 'bot' ? `
      <div class="card"><h3>🖥️ Jouer contre l'ordinateur</h3>
        <div class="muted small" style="margin-bottom:8px">Choisis le niveau du bot et le mode de jeu. Pas de classement, pas d'attente.</div>
        ${modeBtns(S.mode)}
        <button class="btn" style="width:100%;margin-bottom:10px" id="botFreeBtn">${S.botFree ? '∞ Sans horloge : oui' : '⏱ Avec horloge (' + MODES[S.mode].t + ')'}</button>
        <div class="row" style="justify-content:space-between;margin-bottom:4px"><span>Niveau du bot</span><b id="botEloTxt">${S.botElo} Elo</b></div>
        <input type="range" id="botElo" min="400" max="3000" step="50" value="${S.botElo}" style="width:100%">
        <div class="row" style="justify-content:space-between;font-size:11px" ><span class="muted">Débutant</span><span class="muted">Maître</span></div>
        <div class="modes" style="grid-template-columns:repeat(3,1fr);margin:10px 0">${[['w', '⚪', 'Blancs'], ['b', '⚫', 'Noirs'], ['r', '🎲', 'Hasard']].map(([k, ic, n]) => `<button class="mode${S.botCol === k ? ' on' : ''}" data-botcol="${k}"><span class="mi">${ic}</span><b>${n}</b></button>`).join('')}</div>
        <button class="btn primary" style="width:100%" id="botGo">Jouer contre l'ordinateur</button></div>` : ''}
${secNow === 'tour' ? tourHtml() : ''}
      <div class="muted small" style="text-align:center">${S.online ? `${S.online.n} joueur${S.online.n > 1 ? 's' : ''} en ligne · ${S.online.games} partie${S.online.games > 1 ? 's' : ''} en cours` : ''}</div>`;
  } else if (S.tab === 'watch') {
    body = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><b>Parties en direct</b><button class="btn sm" id="gRefresh">↻ Actualiser</button></div>` +
      (S.games === null ? '<div class="spin"></div>' : S.games.length === 0 ? '<div class="muted">Aucune partie en cours pour le moment.</div>' :
        S.games.map((r) => `<div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><div><div><b>${esc(r.white.pseudo)}</b> <span class="muted small">${r.white.elo}</span></div><div><b>${esc(r.black.pseudo)}</b> <span class="muted small">${r.black.elo}</span></div></div><div style="text-align:right"><div class="muted small">${r.bot ? '🤖 vs ordinateur · ' + (r.bmode && r.bmode !== 'free' && MODES[r.bmode] ? MODES[r.bmode].n + ' · ' : '') : ''}${Math.ceil(r.plies / 2)} coups · 👁 ${r.specs}</div><button class="btn sm primary" style="padding:5px 12px;margin-top:6px" data-spec="${r.id}" ${S.connected ? '' : 'disabled'}>Regarder</button></div></div></div>`).join(''));
  } else if (S.tab === 'friend') {
    body = `<div class="card"><h3>Défier un ami</h3><div class="row"><input class="inp" id="fPseudo" placeholder="Pseudo de ton ami" maxlength="16"><button class="btn primary" style="padding:10px 16px" id="fGo" ${S.connected ? '' : 'disabled'}>Défier</button></div>
      <div class="muted small" style="margin-top:10px">Ton ami doit avoir la page d'échecs ouverte (via le launcher).</div>${modeBtns(S.mode)}<div class="muted small" style="margin-top:6px">La partie est classée, ${MODES[S.mode].t}.</div>
      ${S.outgoing ? `<div class="row" style="margin-top:12px;justify-content:space-between"><span>⏳ En attente de <b>${esc(S.outgoing)}</b>…</span><button class="btn sm danger" id="fCancel">Annuler</button></div>` : ''}</div>
      <div class="card"><h3>Défis reçus</h3>${S.incoming.length ? S.incoming.map((c) => `<div class="row" style="justify-content:space-between;margin-bottom:8px"><span>${esc(c.from)} <span class="muted small">(${c.elo}) · ${modeName(c.mode)}</span></span><span class="row"><button class="btn sm primary" style="padding:5px 10px" data-acc="${esc(c.from)}">Accepter</button><button class="btn sm" data-dec="${esc(c.from)}">Refuser</button></span></div>`).join('') : '<div class="muted small">Aucun défi pour le moment.</div>'}</div>`;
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
  side.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; if (S.tab === 'rank') send({ t: 'leaderboard' }); if (S.tab === 'hist') { S.hist = null; S.histWho = null; send({ t: 'history' }); } if (S.tab === 'play') send({ t: 'me' }); if (S.tab === 'watch') { S.games = null; send({ t: 'games_list' }); } renderSide(); });
  if ($('gRefresh')) $('gRefresh').onclick = () => send({ t: 'games_list' });
  if ($('botElo')) $('botElo').oninput = () => { S.botElo = Number($('botElo').value); $('botEloTxt').textContent = S.botElo + ' Elo'; try { localStorage.setItem('sc_botelo', S.botElo); } catch (e) {} };
  side.querySelectorAll('[data-botcol]').forEach((b) => b.onclick = () => { S.botCol = b.dataset.botcol; try { localStorage.setItem('sc_botcol', S.botCol); } catch (e) {} renderSide(); });
  if ($('botFreeBtn')) $('botFreeBtn').onclick = () => { S.botFree = !S.botFree; try { localStorage.setItem('sc_botfree', S.botFree ? '1' : '0'); } catch (e) { /* ok */ } renderSide(); };
  if ($('botGo')) $('botGo').onclick = () => startBot();
  if ($('trainGo')) $('trainGo').onclick = () => startBot({ train: true });
  wireTour(side);
  side.querySelectorAll('[data-sec]').forEach((b) => b.onclick = () => { S.playSec = b.dataset.sec; try { localStorage.setItem('sc_playsec', S.playSec); } catch (e) { /* ok */ } if (S.playSec === 'tour') send({ t: 'tour_list' }); renderSide(); });
  if ($('rvOpen')) $('rvOpen').onclick = () => startReview(S.game);
  side.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { S.mode = b.dataset.mode; try { localStorage.setItem('sc_mode', S.mode); } catch (e) {} renderSide(); });
  side.querySelectorAll('[data-spec]').forEach((b) => b.onclick = () => send({ t: 'spectate', id: Number(b.dataset.spec) }));
  const q = (id) => $(id);
  if (q('qJoin')) q('qJoin').onclick = () => { send({ t: 'queue_join', mode: S.mode }); beep(500, 0.06); };
  if (q('qLeave')) q('qLeave').onclick = () => send({ t: 'queue_leave' });
  if (q('fGo')) { const go = () => { const v = q('fPseudo').value.trim(); if (v) send({ t: 'challenge', to: v, mode: S.mode }); }; q('fGo').onclick = go; q('fPseudo').onkeydown = (e) => { if (e.key === 'Enter') go(); }; }
  if (q('fCancel')) q('fCancel').onclick = () => send({ t: 'challenge_cancel' });
  side.querySelectorAll('[data-acc]').forEach((b) => b.onclick = () => send({ t: 'challenge_accept', from: b.dataset.acc }));
  side.querySelectorAll('[data-dec]').forEach((b) => b.onclick = () => { send({ t: 'challenge_decline', from: b.dataset.dec }); S.incoming = S.incoming.filter((c) => c.from !== b.dataset.dec); renderBanner(); renderSide(); });
  side.querySelectorAll('[data-who]').forEach((a) => a.onclick = () => { S.tab = 'hist'; S.hist = null; S.histWho = a.dataset.who; send({ t: 'history', pseudo: a.dataset.who }); renderSide(); });
  if (q('histMe')) q('histMe').onclick = () => { S.hist = null; S.histWho = null; send({ t: 'history' }); renderSide(); };
}
// ------------------------------------------------------------ tournois
const FMTS = { single: ['⚔️', 'Élimination directe', 'Tu perds, tu es éliminé.'], double: ['🔁', 'Deuxième chance', 'Les perdants se rejouent entre eux : si tu les bats tous, tu remontes en finale.'], rondes: ['🔀', 'Rondes', 'Tout le monde joue chaque ronde, on compte les points.'] };
const fmtName = (f) => (FMTS[f] || FMTS.rondes)[1];
const fmtBtns = (cur) => `<div class="modes">${Object.keys(FMTS).map((k) => `<button class="mode${k === cur ? ' on' : ''}" data-tfmt="${k}"><span class="mi">${FMTS[k][0]}</span><b>${FMTS[k][1]}</b><span class="muted small">${FMTS[k][2]}</span></button>`).join('')}</div>`;
function bracketHtml(T, mine) {
  const card = (m) => {
    if (m.bye) return `<div class="bm"><div class="bn w">${esc(m.a)}</div><div class="bn muted">repos</div></div>`;
    const cl = (n) => 'bn' + (m.win ? (m.win === n ? ' w' : ' l') : '') + (n.toLowerCase() === mine ? ' me' : '');
    return `<div class="bm"><div class="${cl(m.a)}">${esc(m.a)}</div><div class="${cl(m.b)}">${esc(m.b)}</div>${!m.win && m.draws ? '<div class="muted small" style="padding:2px 6px">nulle · on rejoue</div>' : ''}</div>`;
  };
  const lab = { W: T.fmt === 'double' ? 'Tableau principal' : 'Matchs', L: '🔁 Deuxième chance', F: '🏆 Finale' };
  return `<div class="brk">${T.phases.map((ph) => `<div class="bcol"><div class="bh">Tour ${ph.n}</div>${['W', 'L', 'F'].map((br) => { const ms = ph.matches.filter((m) => m.br === br); return ms.length ? `<div class="bl">${br === 'F' && ms[0].f === 2 ? '🏆 Finale (2e manche)' : lab[br]}</div>${ms.map(card).join('')}` : ''; }).join('')}</div>`).join('')}</div>`;
}
const tourRes = (r) => (r === '1-0' ? '1 – 0' : r === '0-1' ? '0 – 1' : r === '1/2-1/2' ? '½ – ½' : r === '0-0' ? 'annulée' : '…');
function tourHtml() {
  const T = S.tour; const mine = S.me ? S.me.pseudo.toLowerCase() : '';
  if (!T) {
    const list = S.tours === null ? '<div class="spin"></div>' : S.tours.length === 0 ? '<div class="muted small">Aucun tournoi ouvert pour le moment. Crée le premier !</div>'
      : S.tours.map((r) => `<div class="row" style="justify-content:space-between;margin-bottom:8px"><span><b>${esc(r.name)}</b><div class="muted small">${esc(r.modeLabel)} · ${esc(fmtName(r.fmt))} · par ${esc(r.host)} · ${r.n} inscrit${r.n > 1 ? 's' : ''}${r.status === 'running' ? ' · en cours' : ''}</div></span>${r.status === 'open' ? `<button class="btn sm primary" data-tjoin="${r.id}" ${S.connected ? '' : 'disabled'}>Rejoindre</button>` : ''}</div>`).join('');
    return `<div class="card"><h3>🏆 Tournois ouverts</h3>${S.champ ? `<div class="muted small" style="margin-bottom:8px">👑 Champion actuel : <b>${esc(S.champ)}</b></div>` : ''}${list}<button class="btn sm" id="tRefresh" style="margin-top:4px">↻ Actualiser</button></div>
      <div class="card"><h3>Créer un tournoi</h3><input class="inp" id="tName" maxlength="30" placeholder="Nom du tournoi" style="margin-bottom:10px">${modeBtns(S.mode)}
      <div style="margin:10px 0 4px"><b>Type de tournoi</b></div>${fmtBtns(S.tourFmt || 'single')}<div class="muted small" style="margin:8px 0">Les inscrits sont tirés au sort. Les parties de tournoi ne changent pas ton Elo. En cas de nulle, le match est rejoué. Tu lances le tournoi quand tu veux.</div>
      <button class="btn primary" style="width:100%" id="tCreate" ${S.connected ? '' : 'disabled'}>Créer le tournoi</button></div>`;
  }
  const host = T.hostKey === mine;
  const rank = `<table><tr><th>#</th><th>Joueur</th><th class="n">Pts</th></tr>${T.players.map((p, i) => `<tr class="${p.pseudo.toLowerCase() === mine ? 'me' : ''}"><td>${i + 1}</td><td>${esc(p.pseudo)} <span class="muted small">${p.elo}</span></td><td class="n"><b>${p.pts}</b></td></tr>`).join('')}</table>`;
  if (T.status === 'open') {
    return `<div class="card"><h3>🏆 ${esc(T.name)}</h3><div class="muted small" style="margin-bottom:8px">${esc(T.modeLabel)} · ${esc(fmtName(T.fmt))} · organisé par <b>${esc(T.host)}</b></div>
      <div style="margin-bottom:6px"><b>${T.n}</b> inscrit${T.n > 1 ? 's' : ''}</div>${T.players.map((p) => `<div class="row" style="justify-content:space-between;padding:3px 0"><span>${esc(p.pseudo)}${p.pseudo.toLowerCase() === T.hostKey ? ' 👑' : ''}</span><span class="muted small">${p.elo} Elo</span></div>`).join('')}
      ${host ? `<button class="btn primary" style="width:100%;margin-top:12px" id="tStart" ${T.n < 2 ? 'disabled' : ''}>▶ Lancer le tournoi${T.n < 2 ? ' (2 joueurs minimum)' : ''}</button><button class="btn danger" style="width:100%;margin-top:8px" id="tLeave">Annuler le tournoi</button>`
        : `<div class="muted small" style="margin-top:10px">En attente du lancement par ${esc(T.host)}…</div><button class="btn danger" style="width:100%;margin-top:8px" id="tLeave">Quitter le tournoi</button>`}</div>`;
  }
  const pairs = T.pairings.map((p) => p.bye ? `<div class="row" style="justify-content:space-between;padding:3px 0"><span>${esc(p.w)}</span><span class="muted small">repos · +1</span></div>` : `<div class="row" style="justify-content:space-between;padding:3px 0"><span>${esc(p.w)} <span class="muted small">vs</span> ${esc(p.b)}</span><b>${tourRes(p.result)}</b></div>`).join('');
  const stTxt = { W: 'en jeu', L: 'deuxième chance', out: 'éliminé', champ: '🥇 vainqueur' };
  const stList = `<table><tr><th>Joueur</th><th>État</th></tr>${T.players.map((p) => `<tr class="${p.pseudo.toLowerCase() === mine ? 'me' : ''}"><td>${esc(p.pseudo)} <span class="muted small">${p.elo}</span></td><td class="${p.st === 'out' ? 'muted' : ''}">${stTxt[p.st] || ''}</td></tr>`).join('')}</table>`;
  if (T.fmt !== 'rondes') {
    const head = T.status === 'running' ? `Tour <b>${T.round}</b> · ${esc(fmtName(T.fmt))} · ${esc(T.modeLabel)}${T.nextIn ? ' · tour suivant dans quelques secondes…' : ''}` : `🥇 <b>${esc(T.winner || '—')}</b> · ${esc(fmtName(T.fmt))}`;
    return `<div class="card"><h3>🏆 ${esc(T.name)}${T.status === 'done' ? ' · terminé' : ''}</h3><div class="muted small" style="margin-bottom:8px">${head}</div>${bracketHtml(T, mine)}</div><div class="card"><h3>Joueurs</h3>${stList}${T.status === 'done' ? '<button class="btn" style="width:100%;margin-top:10px" id="tClose">Fermer</button>' : ''}</div>`;
  }
  if (T.status === 'running') {
    return `<div class="card"><h3>🏆 ${esc(T.name)}</h3><div class="muted small" style="margin-bottom:8px">Ronde <b>${T.round}</b> / ${T.rounds} · ${esc(T.modeLabel)}${T.nextIn ? ' · prochaine ronde dans quelques secondes…' : ''}</div>${pairs}</div><div class="card"><h3>Classement</h3>${rank}</div>`;
  }
  return `<div class="card"><h3>🏆 ${esc(T.name)} · terminé</h3><div style="margin-bottom:8px">🥇 <b>${esc(T.players[0] ? T.players[0].pseudo : '—')}</b></div>${rank}<button class="btn" style="width:100%;margin-top:10px" id="tClose">Fermer</button></div>`;
}
function wireTour(side) {
  const q = (id) => $(id);
  if (q('tName')) { q('tName').value = S.tourName || ''; q('tName').oninput = () => { S.tourName = q('tName').value; }; }
  if (q('tRefresh')) q('tRefresh').onclick = () => send({ t: 'tour_list' });
  if (q('tCreate')) q('tCreate').onclick = () => { send({ t: 'tour_create', name: S.tourName, mode: S.mode, fmt: S.tourFmt || 'single' }); S.tourName = ''; };
  if (q('tStart')) q('tStart').onclick = () => send({ t: 'tour_start', id: S.tour.id });
  if (q('tLeave')) q('tLeave').onclick = () => send({ t: 'tour_leave' });
  if (q('tClose')) q('tClose').onclick = () => { S.tour = null; send({ t: 'tour_list' }); renderSide(); };
  side.querySelectorAll('[data-tfmt]').forEach((b) => b.onclick = () => { S.tourFmt = b.dataset.tfmt; renderSide(); });
  side.querySelectorAll('[data-tjoin]').forEach((b) => b.onclick = () => send({ t: 'tour_join', id: Number(b.dataset.tjoin) }));
}
let resignArmed = 0;
function renderGamePanel(side) {
  const g = S.game; const sans = g.sans || [];
  let rows = '';
  for (let i = 0; i < sans.length; i += 2) rows += `<span class="no">${i / 2 + 1}.</span><span class="m ${i === sans.length - 1 ? 'cur' : ''}">${esc(sans[i])}</span><span class="m ${i + 1 === sans.length - 1 ? 'cur' : ''}">${sans[i + 1] ? esc(sans[i + 1]) : ''}</span>`;
  side.innerHTML = `<div class="tabs"><button class="on" style="cursor:default">Partie en cours</button></div><div class="pane">
    <div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><b>${esc(g.white.pseudo)}</b><span class="muted small">contre</span><b>${esc(g.black.pseudo)}</b></div><div class="muted small" style="text-align:center;margin-top:4px">${modeName(g.mode)} · classée</div></div>
    ${betHtml()}
    ${S.drawIn ? `<div class="card" style="border-color:var(--warn)"><div style="margin-bottom:10px">Ton adversaire propose la nulle.</div><div class="row"><button class="btn sm primary" id="drAcc">Accepter</button><button class="btn sm" id="drDec">Refuser</button></div></div>` : ''}
    <div class="row acts"><button class="btn" id="flipBtn">⇅ Retourner</button><button class="btn" id="drawBtn" ${(g.plies < 2 || S.drawOut) ? 'disabled style="opacity:.5"' : ''}>${S.drawOut ? 'Nulle proposée…' : '½ Proposer nulle'}</button><button class="btn danger" id="resBtn">${g.plies < 2 ? 'Annuler la partie' : 'Abandonner'}</button><button class="btn" id="rxTog">${S.hideRx ? '🙈 Emojis : masqués' : '🙂 Emojis : visibles'}</button></div>
    <div class="card" style="max-height:150px;overflow:auto" id="movesCard"><h3>Coups</h3>${sans.length ? `<div class="moves">${rows}</div>` : '<div class="muted small">Aucun coup joué.</div>'}</div>
    <div style="margin-top:14px">${chatBox('p', 'Discussion avec ton adversaire', true)}</div></div>`;
  const mc = $('movesCard'); if (mc) mc.scrollTop = mc.scrollHeight;
  $('flipBtn').onclick = () => { S.flip = !S.flip; renderBoard(); renderBars(); };
  $('drawBtn').onclick = () => send({ t: 'draw_offer' });
  $('rxTog').onclick = () => { S.hideRx = !S.hideRx; try { localStorage.setItem('sc_hiderx', S.hideRx ? '1' : '0'); } catch (e) { /* ok */ } $('rxTog').textContent = S.hideRx ? '🙈 Emojis : masqués' : '🙂 Emojis : visibles'; };
  if ($('drAcc')) { $('drAcc').onclick = () => send({ t: 'draw_accept' }); $('drDec').onclick = () => send({ t: 'draw_decline' }); }
  $('resBtn').onclick = () => { if (Date.now() - resignArmed < 3000) { send({ t: 'resign' }); resignArmed = 0; } else { resignArmed = Date.now(); $('resBtn').textContent = 'Confirmer ?'; setTimeout(() => { if ($('resBtn') && Date.now() - resignArmed >= 2900) $('resBtn').textContent = g.plies < 2 ? 'Annuler la partie' : 'Abandonner'; }, 3000); } };
}
// ------------------------------------------------------------ jouer contre l'ordinateur (Stockfish local, sans serveur)
const MODE_MS = { bullet: 60000, blitz: 180000, rapid: 600000, random: 600000 };
function randomFen() { // même disposition mélangée pour les deux camps (1 roi, 1 dame, 2 tours, 2 fous, 2 cavaliers, 8 pions)
  const bag = ['k', 'q', 'r', 'r', 'b', 'b', 'n', 'n', 'p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'];
  for (let t = 0; t < 500; t++) {
    const s = bag.slice();
    for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
    const r1 = s.slice(0, 8), r2 = s.slice(8); const wh = (r) => r.map((p) => p.toUpperCase()).join(''); const bl = (r) => r.join('');
    const mk = (turn) => `${bl(r1)}/${bl(r2)}/8/8/8/8/${wh(r2)}/${wh(r1)} ${turn} - - 0 1`;
    try { const x = new Chess(mk('w')), y = new Chess(mk('b')); if (x.inCheck() || y.inCheck() || !x.moves().length || !y.moves().length) continue; return mk('w'); } catch (e) { /* retry */ }
  }
  return undefined;
}
function botClock(color) { const g = S.game; if (!g || g.botFree) return; const now = Date.now(); if (g.plies >= 2) g.clocks[color] = Math.max(0, g.clocks[color] - (now - g.clocksAt)); g.clocksAt = now; }
// ------------------------------------------------------------ mode entraînement (coach Stockfish + Elo estimé)
const PN = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' }, PV = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const TR_PTS = [[30, 300], [50, 500], [65, 800], [75, 1100], [82, 1400], [88, 1800], [93, 2200], [97, 2700]];
const accToElo = (a) => { if (a <= TR_PTS[0][0]) return TR_PTS[0][1]; for (let i = 1; i < TR_PTS.length; i++) if (a <= TR_PTS[i][0]) { const [x0, y0] = TR_PTS[i - 1], [x1, y1] = TR_PTS[i]; return y0 + (y1 - y0) * (a - x0) / (x1 - x0); } return 2800; };
const moveAcc = (loss) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1668));
const trKey = () => 'sc_train_' + ((S.me && S.me.pseudo) || '');
function trainGet() { try { const o = JSON.parse(lsGet(trKey()) || 'null'); if (o && typeof o.elo === 'number') return o; } catch (e) { /* ok */ } return { elo: 400, n: 0 }; }
function trainSave(T) { try { localStorage.setItem(trKey(), JSON.stringify(T)); } catch (e) { /* ok */ } }
function trainOpp() { const T = trainGet(); return T.n === 0 ? 400 : Math.max(400, Math.min(2800, Math.round(T.elo / 50) * 50)); }
function trainUpdate(g, res) {
  const T = trainGet(); const mineW = g.color === 'w'; const sc = res === '1/2-1/2' ? 0.5 : ((res === '1-0') === mineW ? 1 : 0);
  const E = 1 / (1 + Math.pow(10, (g.botElo - T.elo) / 400)); const K = T.n < 3 ? 90 : T.n < 8 ? 50 : 28;
  let elo = T.elo + K * (sc - E); const accs = (g.coach || []).filter((c) => c.acc != null).map((c) => c.acc); let acc = null;
  if (accs.length >= 4) { acc = accs.reduce((x, y) => x + y, 0) / accs.length; const w = T.n < 3 ? 0.5 : 0.25; elo = elo * (1 - w) + accToElo(acc) * w; }
  elo = Math.round(Math.max(100, Math.min(3000, elo))); const old = T.elo; T.elo = elo; T.n++; trainSave(T);
  return { old, elo, acc, n: T.n };
}
const COACH = { w: null, ready: false, fail: false, q: [], cur: null };
function coachPump() {
  if (COACH.cur || !COACH.q.length) return;
  if (COACH.fail) { const q = COACH.q.splice(0); q.forEach((it) => it.cb(null)); return; }
  if (!COACH.ready) return;
  const it = COACH.q.shift(); COACH.cur = it; it.last = null;
  it.timer = setTimeout(() => { if (COACH.cur === it) { COACH.cur = null; it.cb(it.last !== null ? { cp: it.last, best: null } : null); coachPump(); } }, 6000);
  COACH.w.postMessage('position fen ' + it.fen); COACH.w.postMessage('go movetime 450');
}
function coachEngine() {
  if (COACH.w || COACH.fail) return;
  try {
    COACH.w = new Worker(URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(SF_URL)});`], { type: 'text/javascript' })));
    COACH.w.onerror = () => { COACH.fail = true; COACH.w = null; if (COACH.cur) { const c = COACH.cur; COACH.cur = null; clearTimeout(c.timer); c.cb(null); } coachPump(); };
    COACH.w.onmessage = (e) => {
      const l = String(e.data);
      if (l === 'uciok') COACH.w.postMessage('isready');
      else if (l === 'readyok') { COACH.ready = true; coachPump(); }
      else if (l.startsWith('info') && COACH.cur) {
        const d = /depth (\d+)/.exec(l), m = /score (cp|mate) (-?\d+)/.exec(l);
        if (m && d && !/lowerbound|upperbound/.test(l)) { const v = Number(m[2]); const turn = COACH.cur.fen.split(' ')[1]; COACH.cur.last = (m[1] === 'mate' ? (v > 0 ? 3000 - Math.abs(v) * 10 : -3000 + Math.abs(v) * 10) : v) * (turn === 'w' ? 1 : -1); }
      } else if (l.startsWith('bestmove') && COACH.cur) { const c = COACH.cur; COACH.cur = null; clearTimeout(c.timer); c.cb({ cp: c.last === null ? 0 : c.last, best: l.split(' ')[1] || null }); coachPump(); }
    };
    COACH.w.postMessage('uci');
  } catch (e) { COACH.fail = true; }
}
function coachAsk(fen, cb) {
  try {
    const c = new Chess(fen);
    if (c.isCheckmate()) { cb({ cp: c.turn() === 'w' ? -3000 : 3000, best: null }); return; }
    if (c.isDraw() || c.isStalemate() || c.isInsufficientMaterial()) { cb({ cp: 0, best: null }); return; }
  } catch (e) { cb(null); return; }
  coachEngine(); COACH.q.push({ fen, cb }); coachPump();
}
const uciSan = (fen, u) => { try { const c = new Chess(fen); const r = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return r ? r.san : null; } catch (e) { return null; } };
function coachExplain(mv, cls, X) {
  const bad = cls === 'inac' || cls === 'mis' || cls === 'blu'; const out = [];
  const bsan = X.best0 ? uciSan(mv.before, X.best0) : null; let bmv = null;
  if (X.best0) { try { bmv = new Chess(mv.before).move({ from: X.best0.slice(0, 2), to: X.best0.slice(2, 4), promotion: X.best0[4] }); } catch (e) { bmv = null; } }
  if (bad) {
    if (X.cp1m <= -2900) out.push("Tu laisses l'adversaire te mettre échec et mat.");
    else if (X.reply1) {
      try {
        const c = new Chess(mv.after); const rm = c.move({ from: X.reply1.slice(0, 2), to: X.reply1.slice(2, 4), promotion: X.reply1[4] });
        if (rm && rm.captured && PV[rm.captured] >= 1) {
          const recap = c.moves({ verbose: true }).some((m) => m.to === rm.to && m.captured);
          if (!recap) out.push(rm.to === mv.to ? `Tu poses ton ${PN[mv.piece]} en ${mv.to} : il peut être pris et tu ne peux pas reprendre.` : `Ton ${PN[rm.captured]} en ${rm.to} n'est pas protégé : l'adversaire le prend gratuitement.`);
          else if (PV[rm.captured] > PV[rm.piece]) out.push(`Échange défavorable : ton ${PN[rm.captured]} (${PV[rm.captured]}) peut être pris par un ${PN[rm.piece]} (${PV[rm.piece]}).`);
        }
      } catch (e) { /* ok */ }
    }
    if (!out.length && X.cp0m >= 2900 && bsan) out.push(`Tu avais un mat forcé avec ${bsan} !`);
    else if (!out.length && bmv && bmv.captured && PV[bmv.captured] >= 3 && !mv.captured) out.push(`Tu pouvais gagner un ${PN[bmv.captured]} avec ${bsan}.`);
    if (mv.piece === 'q' && mv.before.split(' ').pop() <= 7) out.push('Sortir la dame trop tôt la rend facile à attaquer : développe d\'abord cavaliers et fous.');
    if (mv.piece === 'k' && !/O/.test(mv.san) && Number(mv.before.split(' ').pop()) < 15) out.push('Ton roi se promène trop tôt : roque pour le mettre à l\'abri.');
    if (bsan && bsan !== mv.san && !out.some((t) => t.includes(bsan))) out.push(`Meilleur coup : ${bsan}.`);
  } else if (cls === 'best') {
    if (/#/.test(mv.san)) out.push('Échec et mat, bravo !');
    else if (mv.captured) out.push(`Tu gagnes un ${PN[mv.captured]} proprement.`);
    else if (/O/.test(mv.san)) out.push('Roque : ton roi est en sécurité et ta tour entre en jeu.');
    else if (/\+/.test(mv.san)) out.push('Un échec bien placé qui garde l\'initiative.');
    else if (mv.promotion) out.push('Promotion : excellent !');
    else out.push('C\'est le coup préféré de Stockfish.');
  } else if (cls === 'exc') out.push('Très bon coup, presque le meilleur.' + (bsan && bsan !== mv.san ? ` (Stockfish préférait ${bsan}.)` : ''));
  else out.push('Coup correct.' + (bsan && bsan !== mv.san ? ` Stockfish préférait ${bsan}.` : ''));
  return out.join(' ');
}
function coachJudge(g, mv, ply) {
  const id = g.botId; let A, B, got = 0;
  const fin = () => {
    if (++got < 2) return;
    if (!S.game || S.game.botId !== id || S.game.sans[ply - 1] !== mv.san) return;
    if (!A || !B) { g.coachOff = true; renderSide(); return; }
    const cp0m = mv.color === 'w' ? A.cp : -A.cp, cp1m = mv.color === 'w' ? B.cp : -B.cp;
    const uci = mv.from + mv.to + (mv.promotion || ''); const isBest = A.best === uci || /#/.test(mv.san);
    const loss = isBest ? 0 : Math.max(0, wpct(cp0m) - wpct(cp1m)); const cls = rvClassify(loss, isBest);
    const txt = coachExplain(mv, cls, { best0: A.best, reply1: B.best, cp0m, cp1m });
    g.coach.push({ ply, san: mv.san, cls, loss, acc: moveAcc(loss), txt, best: A.best }); g.coach.sort((x, y) => x.ply - y.ply);
    g.hint = null; renderSide();
  };
  coachAsk(mv.before, (r) => { A = r; fin(); }); coachAsk(mv.after, (r) => { B = r; fin(); });
}
function coachHint(g) {
  const fen = S.chess.fen(); const h = g.hint && g.hint.fen === fen ? g.hint : (g.hint = { fen, best: null, stage: 0, wait: true });
  const show = () => { h.stage = Math.min(2, h.stage + 1); if (h.stage === 2 && h.best) { S.engArrow = { f: h.best.slice(0, 2), t: h.best.slice(2, 4) }; renderMarks(); } g.hints = (g.hints || 0) + 1; renderSide(); };
  if (h.best) { show(); return; }
  coachAsk(fen, (r) => { if (!r || !r.best || !S.game || S.game.botId !== g.botId || S.chess.fen() !== fen) { toast('Indice indisponible pour le moment.'); return; } h.best = r.best; h.wait = false; show(); });
}
const BOT = { w: null, ready: false, fail: false, want: null, timer: 0, gid: 0 };
function botParams(elo) { // niveau Stockfish approximatif + temps de réflexion + part de coups « ratés » pour les bas niveaux
  const skill = elo < 1300 ? 0 : Math.max(0, Math.min(20, Math.round((elo - 1300) / 95)));
  const ms = elo < 1300 ? 40 : Math.round(80 + (elo - 1300) * 0.5);
  const rnd = elo < 1300 ? Math.min(0.9, (1300 - elo) / 950) : 0;
  return { skill, ms, rnd };
}
function botEngine() {
  if (BOT.w || BOT.fail) return;
  try {
    const blob = new Blob([`importScripts(${JSON.stringify(SF_URL)});`], { type: 'text/javascript' });
    BOT.w = new Worker(URL.createObjectURL(blob));
    BOT.w.onmessage = (e) => botMsg(String(e.data));
    BOT.w.onerror = () => { BOT.fail = true; BOT.w = null; BOT.ready = false; if (BOT.want) botFallback(); };
    BOT.w.postMessage('uci');
  } catch (e) { BOT.fail = true; }
}
function botMsg(l) {
  if (l === 'uciok') BOT.w.postMessage('isready');
  else if (l === 'readyok') { BOT.ready = true; if (BOT.want) botGo(); }
  else if (l.startsWith('bestmove') && BOT.want) { const m = l.split(' ')[1]; if (m && m !== '(none)') botApply(m, BOT.gid); else botFallback(); }
}
function botGo() {
  const w = BOT.want; if (!w || !BOT.ready) return;
  const P = botParams(w.elo);
  BOT.w.postMessage('setoption name Skill Level value ' + P.skill);
  BOT.w.postMessage('position fen ' + w.fen); BOT.w.postMessage('go movetime ' + P.ms);
}
function botRandomMove() { // coup au hasard (avec une petite préférence pour les prises)
  const mv = S.chess.moves({ verbose: true }); if (!mv.length) return null;
  const caps = mv.filter((m) => m.captured); const pool = caps.length && Math.random() < 0.4 ? caps : mv;
  const m = pool[Math.floor(Math.random() * pool.length)]; return m.from + m.to + (m.promotion || '');
}
function botFallback() { const m = botRandomMove(); if (m) botApply(m, BOT.gid); }
function botThink() {
  const g = S.game; if (!g || !g.bot || g.over || S.chess.turn() === g.color) return;
  const gid = g.botId; BOT.gid = gid; const P = botParams(g.botElo);
  BOT.want = { fen: S.chess.fen(), elo: g.botElo }; clearTimeout(BOT.timer);
  const minWait = 350 + Math.random() * 450; const t0 = Date.now();
  const go = () => {
    if (!S.game || S.game.botId !== gid || S.game.over) return;
    if (Math.random() < P.rnd) { BOT.want = null; setTimeout(() => botFallback(), 0); return; }
    botEngine();
    if (BOT.fail) { botFallback(); return; }
    if (BOT.ready) botGo();
    BOT.timer = setTimeout(() => { if (BOT.want && S.game && S.game.botId === gid) botFallback(); }, P.ms + 8000);
  };
  setTimeout(go, Math.max(0, minWait - (Date.now() - t0)));
}
function botApply(uci, gid) {
  const g = S.game; if (!g || !g.bot || g.botId !== gid || g.over || S.chess.turn() === g.color) return;
  clearTimeout(BOT.timer); BOT.want = null;
  let r; try { r = S.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { r = null; }
  if (!r) { const m = botRandomMove(); if (m) { try { r = S.chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }); uci = m; } catch (e) { r = null; } } }
  if (!r) return;
  S.engArrow = null; if (g.hint) g.hint = null; botClock(r.color); g.sans.push(r.san); g.plies++; g.last = { from: r.from, to: r.to }; S.sel = null; S.legal = [];
  S.anim = mkAnim(r.from, r.to);
  if (/x/.test(r.san)) sCapture(); else sMove(); if (/[+#]/.test(r.san)) sCheck();
  send({ t: 'bot_move', from: r.from, to: r.to, promotion: r.promotion });
  clearMarks(); renderBoard(); renderBars(); renderSide();
  if (!botEnd() && S.pre) firePre();
}
function botSync() { const g = S.game; if (g && g.bot && !g.over) send({ t: 'bot_start', id: g.srvId, elo: g.botElo, color: g.color, moves: g.sans, startFen: g.startFen, bmode: g.bmode, free: g.botFree }); }
function botPlayed(r) { const g = S.game; S.engArrow = null; if (g.train) { g.hint = null; const h = S.chess.history({ verbose: true }); const mv = h[h.length - 1]; if (mv && mv.before) coachJudge(g, mv, g.sans.length + 1); } botClock(r.color); send({ t: 'bot_move', from: r.from, to: r.to, promotion: r.promotion }); g.sans.push(r.san); g.plies++; if (/[+#]/.test(r.san)) sCheck(); renderBars(); renderSide(); if (!botEnd()) botThink(); }
function botEnd() {
  const g = S.game; const c = S.chess; if (!g || !g.bot || g.over) return !!(g && g.over);
  let res = null, why = '';
  if (c.isCheckmate()) { res = c.turn() === 'w' ? '0-1' : '1-0'; why = 'Échec et mat'; }
  else if (c.isStalemate()) { res = '1/2-1/2'; why = 'Pat'; }
  else if (c.isInsufficientMaterial()) { res = '1/2-1/2'; why = 'Matériel insuffisant'; }
  else if (c.isThreefoldRepetition()) { res = '1/2-1/2'; why = 'Triple répétition'; }
  else if (c.isDraw()) { res = '1/2-1/2'; why = 'Règle des 50 coups'; }
  if (!res) return false;
  botFinish(res, why); return true;
}
function botFinish(res, why) {
  const g = S.game; if (g.over) return; send({ t: 'bot_end', result: res, reason: why }); g.over = { result: res, reason: why, bot: true }; S.pre = null; S.sel = null; S.legal = []; clearTimeout(BOT.timer); BOT.want = null;
  const mineW = g.color === 'w'; const win = res !== '1/2-1/2' && (res === '1-0') === mineW;
  const title = res === '1/2-1/2' ? 'Match nul' : win ? 'Victoire !' : 'Défaite'; const cls = res === '1/2-1/2' ? 'warn' : win ? 'pos' : 'neg';
  let trainTxt = '<div class="muted small" style="margin-top:12px">Partie non classée : ton Elo ne change pas.</div>';
  if (g.train) { const u = trainUpdate(g, res); const d = u.elo - u.old; trainTxt = `<div style="margin-top:14px">🎓 Niveau estimé : <b>${u.old}</b> → <b class="${d >= 0 ? 'pos' : 'neg'}">${u.elo} Elo</b> (${d >= 0 ? '+' : ''}${d})</div><div class="muted small" style="margin-top:6px">${u.acc !== null ? 'Précision de la partie : ' + Math.round(u.acc) + ' %' : 'Partie trop courte pour mesurer ta précision'}${u.n < 3 ? ' · calibration ' + u.n + '/3 : l\'estimation se précise à chaque partie' : ''}</div><div class="muted small">Cet Elo ne change que dans le mode Entraînement.</div>`; }
  renderAll(); if (res !== '1/2-1/2') sEnd(win);
  $('overlay').innerHTML = `<div class="modal"><div class="box"><h2 class="${cls}">${title}</h2><div class="muted">${esc(why)} · contre l'ordinateur (${g.botElo} Elo)</div>${trainTxt}
    <div class="row" style="margin-top:20px;justify-content:center"><button class="btn primary" id="botAgain">Rejouer</button><button class="btn" id="rvBtn">📊 Bilan</button><button class="btn" id="closeR">Fermer</button></div></div></div>`;
  $('rvBtn').onclick = () => { $('overlay').innerHTML = ''; startReview(g); };
  $('botAgain').onclick = () => { $('overlay').innerHTML = ''; startBot({ train: !!g.train }); };
  $('closeR').onclick = () => { $('overlay').innerHTML = ''; };
}
function startBot(o) {
  const train = !!(o && o.train); const free = train || S.botFree;
  const elo = train ? trainOpp() : S.botElo; const col = train ? (Math.random() < 0.5 ? 'w' : 'b') : S.botCol === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : S.botCol;
  const bmode = train ? 'rapid' : S.mode; const sf = bmode === 'random' ? randomFen() : undefined; const ms = free ? 0 : MODE_MS[bmode] || 600000;
  S.chess = sf ? new Chess(sf) : new Chess(); S.queue = null; S.outgoing = null; S.pre = null; S.marks = { sq: {}, ar: [] };
  const me = { pseudo: S.me ? S.me.pseudo : 'Toi', elo: S.me ? S.me.elo : 1000 }, bot = { pseudo: 'Ordinateur', elo };
  S.game = { id: 'bot', botId: Date.now(), bot: true, botElo: elo, color: col, mode: 'bot', bmode, botFree: free, train, coach: [], hints: 0, hint: null, startFen: sf, white: col === 'w' ? me : bot, black: col === 'w' ? bot : me, plies: 0, sans: [], over: null, last: null, clocks: { w: ms, b: ms }, clocksAt: Date.now() };
  S.flip = col === 'b'; S.sel = null; S.legal = []; S.pendingMove = false; S.chatP = []; S.chatS = [];
  S.engArrow = null; $('overlay').innerHTML = ''; renderBanner(); renderAll(); sMove();
  if (train) coachEngine();
  botSync();
  if (col === 'b') botThink();
}
function coachCard(g) {
  const T = trainGet(); const last = g.coach[g.coach.length - 1]; const cnt = (k) => g.coach.filter((c) => c.cls === k).length;
  let v;
  if (g.coachOff) v = '<div class="muted small">Le coach n\'est pas disponible (moteur Stockfish non chargé). Tu peux quand même jouer.</div>';
  else if (!last) v = `<div class="muted small">${g.coach.length === 0 && g.sans.length ? 'Le coach analyse ton coup…' : 'Joue ton premier coup : le coach te dira si c\'est bien.'}</div>`;
  else { const C = RV_CLS[last.cls]; v = `<div class="row" style="gap:8px;align-items:flex-start"><span style="background:${C.col};color:#111;border-radius:6px;padding:2px 8px;font-weight:700;white-space:nowrap">${C.sym} ${C.n}</span><div><b>${esc(last.san)}</b><div class="small" style="margin-top:3px">${esc(last.txt)}</div></div></div>`; }
  const hint = g.hint && g.hint.stage >= 1 && g.hint.best ? `<div class="small" style="margin-top:8px;color:var(--accent)">💡 ${g.hint.stage === 1 ? 'Idée : cherche un bon coup avec ton ' + PN[(S.chess.get(g.hint.best.slice(0, 2)) || { type: 'p' }).type] + '.' : 'Voici le meilleur coup (flèche sur l\'échiquier).'}</div>` : '';
  const canHint = !g.coachOff && !g.over && S.chess.turn() === g.color;
  return `<div class="card" style="padding:12px"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>🎓 Coach</b><span class="muted small">Niveau estimé : <b>${T.n ? T.elo + ' Elo' : 'à déterminer'}</b></span></div>${v}${hint}
    <div class="muted small" style="margin-top:8px">★ ${cnt('best')} · ✓ ${cnt('exc')} · • ${cnt('good')} · ?! ${cnt('inac')} · ? ${cnt('mis')} · ?? ${cnt('blu')}</div></div>`;
}
function renderBotPanel(side) {
  const g = S.game; const sans = g.sans || [];
  let rows = '';
  for (let i = 0; i < sans.length; i += 2) rows += `<span class="no">${i / 2 + 1}.</span><span class="m ${i === sans.length - 1 ? 'cur' : ''}">${esc(sans[i])}</span><span class="m ${i + 1 === sans.length - 1 ? 'cur' : ''}">${sans[i + 1] ? esc(sans[i + 1]) : ''}</span>`;
  const canUndo = g.plies >= 1 && S.chess.turn() === g.color && g.plies >= (g.color === 'w' ? 2 : 3);
  side.innerHTML = `<div class="tabs"><button class="on" style="cursor:default">${g.train ? '🎓 Entraînement' : "Contre l'ordinateur"}</button></div><div class="pane">
    <div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><b>${esc(g.white.pseudo)}</b><span class="muted small">contre</span><b>${esc(g.black.pseudo)}</b></div><div class="muted small" style="text-align:center;margin-top:4px">🤖 Niveau ${g.botElo} Elo · ${g.train ? 'coach actif' : g.botFree ? 'sans horloge' : modeName(g.bmode)} · non classée</div></div>${g.train ? coachCard(g) : ''}
    <div class="row acts"><button class="btn" id="flipBtn">⇅ Retourner</button><button class="btn" id="undoBtn" ${canUndo ? '' : 'disabled style="opacity:.5"'}>↩ Reprendre mon coup</button><button class="btn danger" id="resBtn">Abandonner</button></div>
    <div class="card" style="max-height:200px;overflow:auto" id="movesCard"><h3>Coups</h3>${sans.length ? `<div class="moves">${rows}</div>` : '<div class="muted small">Aucun coup joué.</div>'}</div></div>`;
  const mc = $('movesCard'); if (mc) mc.scrollTop = mc.scrollHeight;
  $('flipBtn').onclick = () => { S.flip = !S.flip; renderBoard(); renderBars(); };
  if ($('hintBtn')) $('hintBtn').onclick = () => coachHint(g);
  if ($('trEvBtn')) $('trEvBtn').onclick = () => { S.trEval = !S.trEval; try { localStorage.setItem('sc_treval', S.trEval ? '1' : '0'); } catch (e) { /* ok */ } EV.last = ''; evUpdate(); renderSide(); };
  if ($('trBestBtn')) $('trBestBtn').onclick = () => { S.trBest = !S.trBest; try { localStorage.setItem('sc_trbest', S.trBest ? '1' : '0'); } catch (e) { /* ok */ } S.engArrow = null; EV.last = ''; renderMarks(); evUpdate(); renderSide(); };
  $('undoBtn').onclick = () => {
    if (!canUndo) return; send({ t: 'bot_undo' }); S.chess.undo(); S.chess.undo(); g.sans.splice(-2); g.plies -= 2; S.engArrow = null; if (g.train) { g.coach = g.coach.filter((c) => c.ply <= g.sans.length); g.hint = null; }
    const h = S.chess.history({ verbose: true }); g.last = h.length ? { from: h[h.length - 1].from, to: h[h.length - 1].to } : null; S.sel = null; S.legal = []; S.pre = null; g.clocksAt = Date.now(); renderAll();
  };
  $('resBtn').onclick = () => { if (Date.now() - resignArmed < 3000) { resignArmed = 0; botFinish(g.color === 'w' ? '0-1' : '1-0', 'Abandon'); } else { resignArmed = Date.now(); $('resBtn').textContent = 'Confirmer ?'; setTimeout(() => { if ($('resBtn') && Date.now() - resignArmed >= 2900) $('resBtn').textContent = 'Abandonner'; }, 3000); } };
}
// ------------------------------------------------------------ bilan de partie (analyse Stockfish, comme chess.com)
const RV_CLS = {
  best: { sym: '★', n: 'Meilleur', col: '#6fbf73' }, exc: { sym: '✓', n: 'Excellent', col: '#8fd18a' }, good: { sym: '•', n: 'Bon', col: '#a5b4a0' },
  inac: { sym: '?!', n: 'Imprécision', col: '#e8c04a' }, mis: { sym: '?', n: 'Erreur', col: '#e8903a' }, blu: { sym: '??', n: 'Gaffe', col: '#e0524a' },
};
const wpct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
function rvClassify(loss, isBest) { return isBest ? 'best' : loss < 3 ? 'exc' : loss < 6 ? 'good' : loss < 12 ? 'inac' : loss < 24 ? 'mis' : 'blu'; }
function rvAnalyse(fens, token, onProg) {
  return new Promise((resolve, reject) => {
    const cp = new Array(fens.length).fill(0), best = new Array(fens.length).fill(null); const todo = [];
    fens.forEach((f, i) => {
      const c = new Chess(f);
      if (c.isCheckmate()) cp[i] = c.turn() === 'w' ? -3000 : 3000;
      else if (c.isDraw() || c.isStalemate() || c.isInsufficientMaterial()) cp[i] = 0;
      else todo.push(i);
    });
    let k = 0, last = null, w;
    const finish = (ok, e) => { try { w && w.terminate(); } catch (x) { /* ok */ } ok ? resolve({ cp, best }) : reject(e); };
    const next = () => {
      if (!S.rev || S.rev.token !== token) { finish(false, new Error('annulé')); return; }
      if (k >= todo.length) { finish(true); return; }
      onProg(k, todo.length); last = null; const f = fens[todo[k]];
      w.postMessage('position fen ' + f); w.postMessage('go movetime 800');
    };
    try {
      w = new Worker(URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(SF_URL)});`], { type: 'text/javascript' })));
    } catch (e) { reject(e); return; }
    const to = setTimeout(() => finish(false, new Error('délai')), 120000);
    w.onerror = () => { clearTimeout(to); finish(false, new Error('moteur')); };
    w.onmessage = (e) => {
      const l = String(e.data);
      if (l === 'uciok') w.postMessage('isready');
      else if (l === 'readyok') next();
      else if (l.startsWith('info')) {
        const d = /depth (\d+)/.exec(l), m = /score (cp|mate) (-?\d+)/.exec(l);
        if (m && d && !/lowerbound|upperbound/.test(l)) { const i = todo[k]; const turn = fens[i].split(' ')[1]; const v = Number(m[2]); last = (m[1] === 'mate' ? (v > 0 ? 3000 - Math.abs(v) * 10 : -3000 + Math.abs(v) * 10) : v) * (turn === 'w' ? 1 : -1); }
      } else if (l.startsWith('bestmove')) {
        const i = todo[k]; best[i] = l.split(' ')[1] || null; if (last !== null) cp[i] = last; k++;
        if (k >= todo.length) clearTimeout(to);
        next();
      }
    };
    w.postMessage('uci');
  });
}
function startReview(g) {
  const sans = (g && g.sans) || []; if (sans.length < 2) { toast('Pas assez de coups pour un bilan.'); return; }
  const ch = g.startFen ? new Chess(g.startFen) : new Chess(); const fens = [ch.fen()], mv = [];
  for (const s of sans) { let r; try { r = ch.move(s); } catch (e) { break; } mv.push(r); fens.push(ch.fen()); }
  const token = Date.now(); const prev = S.game;
  S.rev = { token, prev, fens, mv, sans: mv.map((m) => m.san), cp: null, best: null, idx: 0, prog: [0, 1], err: null, stats: null, arrow: true, startFen: g.startFen, color: g.spec || g.rev ? 'w' : g.color, white: g.white, black: g.black, over: g.over };
  S.game = { rev: true, spec: true, color: 'w', white: g.white, black: g.black, startFen: g.startFen, over: g.over || { result: '*' }, sans: [], plies: 0, last: null, mode: g.mode, clocks: { w: 0, b: 0 } };
  S.pre = null; S.sel = null; S.legal = []; S.drag = null; S.engArrow = null; S.marks = { sq: {}, ar: [] };
  S.flip = S.rev.color === 'b'; $('overlay').innerHTML = '';
  rvGoto(0);
  rvAnalyse(fens, token, (i, n) => { if (S.rev && S.rev.token === token) { S.rev.prog = [i, n]; const el = $('rvProg'); if (el) el.textContent = `Analyse… ${i}/${n}`; } })
    .then(({ cp, best }) => { if (!S.rev || S.rev.token !== token) return; rvStats(cp, best); rvGoto(S.rev.idx); })
    .catch((e) => { if (!S.rev || S.rev.token !== token) return; S.rev.err = e.message === 'annulé' ? null : 'Analyse impossible (moteur non chargé). Réessaie plus tard.'; if (S.rev.err) renderSide(); });
}
function rvStats(cp, best) {
  const R = S.rev; R.cp = cp; R.best = best; R.cls = []; R.loss = [];
  const acc = { w: [], b: [] }, cnt = { w: {}, b: {} };
  R.mv.forEach((m, i) => {
    const c = m.color; const pw0 = wpct(cp[i]), pw1 = wpct(cp[i + 1]); const e0 = c === 'w' ? pw0 : 100 - pw0, e1 = c === 'w' ? pw1 : 100 - pw1;
    const loss = Math.max(0, e0 - e1); const uci = m.from + m.to + (m.promotion || '');
    const k = rvClassify(loss, best[i] && best[i] === uci); R.cls.push(k); R.loss.push(loss);
    acc[c].push(Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669))); cnt[c][k] = (cnt[c][k] || 0) + 1;
  });
  const avg = (x) => (x.length ? Math.round(x.reduce((p, q) => p + q, 0) / x.length) : 0);
  R.stats = { acc: { w: avg(acc.w), b: avg(acc.b) }, cnt };
}
function rvGoto(i) {
  const R = S.rev; if (!R) return; i = Math.max(0, Math.min(R.mv.length, i)); R.idx = i; const g = S.game;
  S.chess.load(R.fens[i]); g.sans = R.sans.slice(0, i); g.plies = i; g.last = i ? { from: R.mv[i - 1].from, to: R.mv[i - 1].to } : null;
  S.sel = null; S.legal = [];
  const alt = R.cls && i > 0 && R.cls[i - 1] !== 'best' && R.best && R.best[i - 1] ? R.best[i - 1] : null;
  S.engArrow = R.arrow && alt ? { f: alt.slice(0, 2), t: alt.slice(2, 4) } : null;
  renderBoard(); renderBars(); renderSide();
}
function rvPaintBar() {
  const bar = $('evalbar'), R = S.rev; if (!bar || !R) return;
  bar.classList.toggle('hidden', !R.cp); if (!R.cp) return; bar.classList.toggle('flip', S.flip);
  const cp = R.cp[R.idx]; $('evw').style.height = Math.max(2, Math.min(98, wpct(cp))) + '%';
  const t = $('evt'); const ab = Math.abs(cp); t.textContent = ab >= 2900 ? '#' : (ab / 100).toFixed(1); const white = cp >= 0; const atBottom = white !== S.flip;
  t.style.top = atBottom ? 'auto' : '4px'; t.style.bottom = atBottom ? '4px' : 'auto'; t.style.color = white ? '#222' : '#eee';
}
function rvGraph(R) {
  const n = R.mv.length; const W = 300, H = 64; const x = (i) => (n ? (i / n) * W : 0);
  const pts = R.cp.map((c, i) => `${x(i).toFixed(1)},${(H - (wpct(c) / 100) * H).toFixed(1)}`);
  return `<svg class="rvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" id="rvGraph"><rect width="${W}" height="${H}" fill="#2a2433"/><polygon fill="#ece7dc" points="0,${H} ${pts.join(' ')} ${W},${H}"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#7a6f8a" stroke-width=".6" stroke-dasharray="3 3"/><line x1="${x(R.idx)}" x2="${x(R.idx)}" y1="0" y2="${H}" stroke="#a974ff" stroke-width="1.6"/></svg>`;
}
function renderReviewPanel(side) {
  const R = S.rev; const g = S.game; const n = R.mv.length;
  let head;
  if (R.err) head = `<div class="card"><div class="neg">${esc(R.err)}</div></div>`;
  else if (!R.stats) head = `<div class="card" style="text-align:center"><div class="spin"></div><div id="rvProg" class="muted">Analyse… ${R.prog[0]}/${R.prog[1]}</div></div>`;
  else {
    const row = (k) => `<tr><td style="color:${RV_CLS[k].col}">${RV_CLS[k].sym} ${RV_CLS[k].n}</td><td class="n">${R.stats.cnt.w[k] || 0}</td><td class="n">${R.stats.cnt.b[k] || 0}</td></tr>`;
    head = `<div class="card"><h3>Précision</h3><div class="row" style="justify-content:space-around"><div style="text-align:center"><div class="big">${R.stats.acc.w}%</div><span class="muted small">${esc(R.white.pseudo)}</span></div><div style="text-align:center"><div class="big">${R.stats.acc.b}%</div><span class="muted small">${esc(R.black.pseudo)}</span></div></div>
      ${rvGraph(R)}<table style="margin-top:8px"><tr><th></th><th class="n">Blancs</th><th class="n">Noirs</th></tr>${['best', 'exc', 'good', 'inac', 'mis', 'blu'].map(row).join('')}</table></div>`;
  }
  let info = '';
  if (R.stats && R.idx > 0) {
    const k = R.cls[R.idx - 1], m = R.mv[R.idx - 1]; const alt = R.best[R.idx - 1];
    let altSan = ''; if (alt && k !== 'best') { try { altSan = new Chess(R.fens[R.idx - 1]).move({ from: alt.slice(0, 2), to: alt.slice(2, 4), promotion: alt[4] }).san; } catch (e) { /* ok */ } }
    info = `<div class="card" style="padding:12px"><b style="color:${RV_CLS[k].col}">${RV_CLS[k].sym} ${esc(m.san)} · ${RV_CLS[k].n}</b>${altSan ? `<div class="muted small" style="margin-top:4px">Meilleur coup : <b>${esc(altSan)}</b>${R.arrow ? ' (flèche verte)' : ''}</div>` : ''}</div>`;
  }
  let rows = '';
  for (let i = 0; i < n; i += 2) {
    const cell = (j) => (j < n ? `<span class="m ${R.idx === j + 1 ? 'cur' : ''}" data-rv="${j + 1}" style="cursor:pointer">${R.cls ? `<i style="color:${RV_CLS[R.cls[j]].col};font-style:normal">${RV_CLS[R.cls[j]].sym}</i> ` : ''}${esc(R.sans[j])}</span>` : '<span class="m"></span>');
    rows += `<span class="no">${i / 2 + 1}.</span>${cell(i)}${cell(i + 1)}`;
  }
  side.innerHTML = `<div class="tabs"><button class="on" style="cursor:default">📊 Bilan de la partie</button></div><div class="pane">
    <div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><b>${esc(R.white.pseudo)}</b><span class="muted small">contre</span><b>${esc(R.black.pseudo)}</b></div></div>
    ${head}${info}
    <div class="row" style="justify-content:center;margin-bottom:10px"><button class="btn" id="rvFirst">⏮</button><button class="btn" id="rvPrev">◀</button><button class="btn" id="rvNext">▶</button><button class="btn" id="rvLast">⏭</button></div>
    <div class="card" style="max-height:200px;overflow:auto" id="movesCard"><h3>Coups</h3><div class="moves">${rows}</div></div>
    <div class="row" style="flex-wrap:wrap"><button class="btn" id="flipBtn">⇅ Retourner</button><button class="btn" id="rvArrow">🎯 Meilleur coup : ${R.arrow ? 'oui' : 'non'}</button><button class="btn danger" id="rvExit">Quitter le bilan</button></div></div>`;
  const cur = side.querySelector('.m.cur'); if (cur && $('movesCard')) $('movesCard').scrollTop = Math.max(0, cur.offsetTop - 80);
  $('rvFirst').onclick = () => rvGoto(0); $('rvPrev').onclick = () => rvGoto(R.idx - 1); $('rvNext').onclick = () => rvGoto(R.idx + 1); $('rvLast').onclick = () => rvGoto(n);
  $('flipBtn').onclick = () => { S.flip = !S.flip; renderBoard(); renderBars(); };
  $('rvArrow').onclick = () => { R.arrow = !R.arrow; rvGoto(R.idx); };
  $('rvExit').onclick = exitReview;
  side.querySelectorAll('[data-rv]').forEach((e) => e.onclick = () => rvGoto(Number(e.dataset.rv)));
  const gr = $('rvGraph'); if (gr) gr.onclick = (e) => { const b = gr.getBoundingClientRect(); rvGoto(Math.round(((e.clientX - b.left) / b.width) * n)); };
}
function exitReview() {
  const R = S.rev; if (!R) return; S.rev = null; S.engArrow = null; S.game = R.prev; S.pre = null;
  const f = R.fens[R.fens.length - 1]; S.chess.load(f); $('evalbar').classList.add('hidden'); renderAll();
}
document.addEventListener('keydown', (e) => {
  if (!S.rev || /INPUT|TEXTAREA/.test((e.target.tagName || ''))) return;
  if (e.key === 'ArrowLeft') { rvGoto(S.rev.idx - 1); e.preventDefault(); } else if (e.key === 'ArrowRight') { rvGoto(S.rev.idx + 1); e.preventDefault(); }
  else if (e.key === 'Home') rvGoto(0); else if (e.key === 'End') rvGoto(S.rev.mv.length);
});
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
window.__S = S; window.__EV = EV; // pour les tests
