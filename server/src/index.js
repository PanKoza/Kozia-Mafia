import 'dotenv/config';
import { timingSafeEqual } from 'crypto';
import http from 'http';
import cors from 'cors';
import express from 'express';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';

import { autopilotTick, ensureAuto, setReady, updateAutoSettings } from './game/autopilot.js';
import * as E from './game/engine.js';
import * as M from './game/minigames.js';
import { GameError } from './game/util.js';
import { adminView, gameSummary, playerView } from './game/views.js';
import { initPush, publicKey, pushToPlayer } from './push.js';
import { cleanupStaleGames, dbStatus, deleteGame, flushAll, games, initStore, saveGame } from './store.js';

const {
  PORT = 4000,
  MONGODB_URI,
  ADMIN_PASSWORD = 'admin',
  JWT_SECRET = 'dev-secret-change-me',
  CLIENT_URL = '*',
} = process.env;

if (!process.env.ADMIN_PASSWORD) console.warn('⚠️  Brak ADMIN_PASSWORD – domyślne hasło hosta to "admin".');

/* CORS: CLIENT_URL = comma-separated origins. Tolerates trailing slashes, paths, spaces, quotes, case,
 * and supports wildcards like https://*.vercel.app (handy for Vercel preview deployments). */
const normOrigin = (s) => {
  const v = String(s || '').trim().replace(/^['"]|['"]$/g, '').toLowerCase();
  if (v === '*' || v.includes('*')) return v.replace(/\/+$/, '');
  try {
    return new URL(v).origin;
  } catch {
    return v.replace(/\/+$/, '');
  }
};
const origins = CLIENT_URL.split(',').map(normOrigin).filter(Boolean);
const wildcard = (pattern) => new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]+') + '$');
const matchers = origins.filter((o) => o !== '*').map((o) => (o.includes('*') ? wildcard(o) : o));
const corsOrigin = origins.includes('*')
  ? true
  : (origin, cb) => {
      if (!origin) return cb(null, true); // curl, same-origin, health checks
      const o = normOrigin(origin);
      const ok = matchers.some((m) => (typeof m === 'string' ? m === o : m.test(o)));
      if (!ok) console.warn(`🚫 CORS: odrzucono ${origin}. Dozwolone (CLIENT_URL): ${origins.join(', ')}`);
      cb(null, ok);
    };
console.log(`🌐 CORS – dozwolone adresy: ${origins.join(', ') || '(brak)'}`);

const app = express();
app.set('trust proxy', 1); // Render/Vercel sit in front – req.ip must be the real client IP
app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '50kb' }));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: corsOrigin }, pingInterval: 20000, pingTimeout: 25000 });

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const safeEqual = (a, b) => {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && timingSafeEqual(ba, bb);
};

const verifyAdmin = (token) => {
  try {
    return jwt.verify(token, JWT_SECRET)?.admin === true;
  } catch {
    return false;
  }
};

const requireAdmin = (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!verifyAdmin(token)) return res.status(401).json({ error: 'Brak autoryzacji.' });
  next();
};

const findGame = (code) => {
  const g = games.get(String(code || '').toUpperCase());
  if (g) ensureAuto(g); // games saved before the autopilot existed
  return g;
};
const room = (code) => `g:${code}`;

/** Push the fresh, personalised state to every socket of the game + deliver notifications. */
async function broadcast(g) {
  const sockets = await io.in(room(g.code)).fetchSockets();
  const visiblePlayers = new Set();
  // Each view is built once per broadcast, even if a player has several tabs open.
  let admin = null;
  const views = new Map();
  for (const s of sockets) {
    if (s.data.admin) {
      admin ??= adminView(g);
      s.emit('state', admin);
      continue;
    }
    const p = g.players.find((x) => x.id === s.data.playerId);
    if (!p) {
      s.emit('kicked');
      s.leave(room(g.code));
      continue;
    }
    if (s.data.visible) visiblePlayers.add(p.id);
    if (!views.has(p.id)) views.set(p.id, playerView(g, p));
    s.emit('state', views.get(p.id));
  }

  const queue = g._notify || [];
  g._notify = [];
  const pushes = [];
  for (const n of queue) {
    const targets = g.players.filter((p) =>
      n.to === 'all' ? true : n.to === 'mafia' ? p.role === 'mafia' && p.alive : p.id === n.to
    );
    const ids = new Set(targets.map((p) => p.id));
    for (const s of sockets) if (!s.data.admin && ids.has(s.data.playerId)) s.emit('notify', { title: n.title, body: n.body });
    for (const p of targets) {
      if (visiblePlayers.has(p.id)) continue; // app is open – in-app toast is enough
      pushes.push(pushToPlayer(p, { title: n.title, body: n.body, url: `/play/${g.code}`, tag: `km-${g.code}` }));
    }
  }
  // Web pushes go out in parallel instead of one after another.
  if ((await Promise.all(pushes)).some(Boolean)) saveGame(g);
}

/**
 * Bursts of actions (poker, blackjack, many votes at once) are coalesced into one broadcast per game
 * every BROADCAST_MS, so the small free-tier CPU builds each player's view once instead of per action.
 */
const BROADCAST_MS = 60;
const pendingBroadcasts = new Map();
function scheduleBroadcast(g) {
  if (pendingBroadcasts.has(g.code)) return;
  pendingBroadcasts.set(
    g.code,
    setTimeout(() => {
      pendingBroadcasts.delete(g.code);
      broadcast(g).catch((e) => console.error('Błąd rozsyłania stanu', g.code, e));
    }, BROADCAST_MS)
  );
}

/** Lets the autopilot react right away (e.g. start a countdown) – errors never break the action itself. */
function tick(g, opts) {
  try {
    return autopilotTick(g, opts);
  } catch (e) {
    console.error('Błąd autopilota', g.code, e);
    return false;
  }
}

function commit(g) {
  tick(g);
  g.updatedAt = Date.now();
  saveGame(g);
  scheduleBroadcast(g);
}

/* ------------------------------------------------------------------ */
/* REST API                                                            */
/* ------------------------------------------------------------------ */

app.get('/api/health', (_req, res) => res.json({ ok: true, games: games.size, db: dbStatus() }));

app.get('/api/push/key', (_req, res) => res.json({ publicKey }));

app.post('/api/admin/login', (req, res) => {
  if (!safeEqual(req.body?.password ?? '', ADMIN_PASSWORD)) return res.status(401).json({ error: 'Złe hasło.' });
  res.json({ token: jwt.sign({ admin: true }, JWT_SECRET, { expiresIn: '30d' }) });
});

app.get('/api/admin/games', requireAdmin, (_req, res) => {
  res.json([...games.values()].map(gameSummary).sort((a, b) => b.createdAt - a.createdAt));
});

app.post('/api/admin/games', requireAdmin, (req, res) => {
  const { name, password, mafiaCount, revealRoles = true, autopilot = true } = req.body || {};
  if (!password || String(password).length < 3) return res.status(400).json({ error: 'Hasło do gry musi mieć min. 3 znaki.' });
  const g = E.createGame({ name, mafiaCount, revealRoles, autopilot }, new Set(games.keys()));
  g.password = String(password).slice(0, 40);
  games.set(g.code, g);
  saveGame(g);
  res.json(gameSummary(g));
});

app.delete('/api/admin/games/:code', requireAdmin, async (req, res) => {
  const g = findGame(req.params.code);
  if (!g) return res.status(404).json({ error: 'Nie ma takiej gry.' });
  io.in(room(g.code)).emit('kicked');
  clearTimeout(pendingBroadcasts.get(g.code));
  pendingBroadcasts.delete(g.code);
  await deleteGame(g.code);
  res.json({ ok: true });
});

/** The host joins their own game as a player (gets a normal player session with host controls). */
app.post('/api/admin/games/:code/host-join', requireAdmin, async (req, res) => {
  const g = findGame(req.params.code);
  if (!g) return res.status(404).json({ error: 'Nie ma takiej gry.' });
  const wanted = String(req.body?.nick ?? '').trim().toLowerCase();
  // Same host nick again (e.g. another device or cleared browser) → the same seat.
  let p = g.players.find((x) => x.isHost && (!wanted || x.nick.toLowerCase() === wanted));
  try {
    if (!p) p = E.addPlayer(g, req.body?.nick, { isHost: true });
  } catch (e) {
    if (e instanceof GameError) return res.status(400).json({ error: e.message });
    throw e;
  }
  commit(g);
  res.json({ token: p.token, playerId: p.id, code: g.code, nick: p.nick });
});

/**
 * Anyone can create a game from the home screen. The creator joins straight away as a playing host
 * (spoiler-free host controls in the player app). Limited per IP so the server can't be flooded.
 */
const CREATE_LIMIT = 5; // games per IP …
const CREATE_WINDOW_MS = 60 * 60 * 1000; // … per hour
const MAX_GAMES = 500;
const createLog = new Map(); // ip -> timestamps
app.post('/api/games', (req, res) => {
  const now = Date.now();
  const ip = req.ip || 'unknown';
  const recent = (createLog.get(ip) || []).filter((t) => now - t < CREATE_WINDOW_MS);
  if (recent.length >= CREATE_LIMIT)
    return res.status(429).json({ error: 'Za dużo nowych gier z tego urządzenia. Spróbuj za godzinę.' });
  if (games.size >= MAX_GAMES) return res.status(503).json({ error: 'Serwer jest pełny. Spróbuj później.' });

  const { name, password, nick, mafiaCount, revealRoles = true, autopilot = true } = req.body || {};
  if (!password || String(password).trim().length < 3) return res.status(400).json({ error: 'Hasło do gry musi mieć min. 3 znaki.' });
  if (String(nick ?? '').trim().length < 2) return res.status(400).json({ error: 'Podaj swój pseudonim (min. 2 znaki).' });

  const g = E.createGame({ name, mafiaCount: Math.min(10, Number(mafiaCount) || 2), revealRoles, autopilot }, new Set(games.keys()));
  g.password = String(password).trim().slice(0, 40);
  let p;
  try {
    p = E.addPlayer(g, nick, { isHost: true });
  } catch (e) {
    if (e instanceof GameError) return res.status(400).json({ error: e.message });
    throw e;
  }
  games.set(g.code, g);
  recent.push(now);
  createLog.set(ip, recent);
  commit(g);
  res.json({ code: g.code, token: p.token, playerId: p.id, nick: p.nick });
});

// Forget old rate-limit entries.
setInterval(() => {
  const now = Date.now();
  for (const [ip, ts] of createLog) if (!ts.some((t) => now - t < CREATE_WINDOW_MS)) createLog.delete(ip);
}, CREATE_WINDOW_MS).unref();

app.get('/api/games/:code', (req, res) => {
  const g = findGame(req.params.code);
  if (!g) return res.status(404).json({ error: 'Nie znaleziono gry. Sprawdź link.' });
  res.json({ code: g.code, name: g.name, status: g.status, players: g.players.length });
});

app.post('/api/games/:code/join', async (req, res) => {
  const g = findGame(req.params.code);
  if (!g) return res.status(404).json({ error: 'Nie znaleziono gry.' });
  if (!safeEqual(String(req.body?.password ?? '').trim(), g.password))
    return res.status(401).json({ error: 'Nieprawidłowe hasło do gry.' });
  try {
    const p = E.addPlayer(g, req.body?.nick);
    await commit(g);
    res.json({ token: p.token, playerId: p.id, code: g.code });
  } catch (e) {
    if (e instanceof GameError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

/* ------------------------------------------------------------------ */
/* Socket.io                                                           */
/* ------------------------------------------------------------------ */

const PLAYER_ACTIONS = {
  city_vote: (g, p, a) => E.castCityVote(g, p, a.targetId),
  mafia_vote: (g, p, a) => E.mafiaVote(g, p, a.targetId ?? null),
  mafia_chat: (g, p, a) => E.mafiaChat(g, p, a.text),
  protect: (g, p, a) => E.bodyguardProtect(g, p, a.targetId),
  sheriff_check: (g, p, a) => E.sheriffCheck(g, p, a.targetId),
  use_card: (g, p, a) => E.useCard(g, p, a.cardId, a.targetId),
  nominate: (g, p, a) => M.nominate(g, p, a.targetId),
  war_play: (g, p, a) => M.warPlay(g, p, a.value),
  market_token: (g, p, a) => M.marketToken(g, p, a),
  market_prices: (g, p, a) => M.marketSetPrices(g, p, a.prices),
  skill_submit: (g, p, a) => M.skillSubmit(g, p, a.score),
  blackjack: (g, p, a) => M.blackjackAction(g, p, a),
  poker: (g, p, a) => M.pokerAction(g, p, a),
  race: (g, p, a) => M.raceAction(g, p, a),
  trust_choose: (g, p, a) => M.trustChoose(g, p, a),
  medic_revive: (g, p, a) => E.medicRevive(g, p, a.targetId),
  ready: (g, p, a) => setReady(g, p, a.ready !== false),
};

const ADMIN_ACTIONS = {
  start: (g) => E.startGame(g),
  settings: (g, a) => E.updateSettings(g, a),
  set_password: (g, a) => {
    if (!a.password || String(a.password).length < 3) throw new GameError('Hasło musi mieć min. 3 znaki.');
    g.password = String(a.password).slice(0, 40);
  },
  kick: (g, a) => E.kickPlayer(g, a.playerId),
  city_vote_start: (g) => E.startCityVote(g),
  city_vote_end: (g) => E.endCityVote(g),
  night_start: (g) => E.startNight(g),
  night_end: (g) => E.endNight(g),
  minigame_start: (g, a) => M.startMinigame(g, a),
  minigame_advance: (g) => M.advanceMinigame(g),
  minigame_close: (g) => M.closeMinigame(g),
  poker_next: (g) => M.pokerHost(g, 'next'),
  poker_force: (g) => M.pokerHost(g, 'force'),
  host_nominate: (g, a) => M.hostNominate(g, a.targetId),
  eliminate: (g, a) => E.hostEliminate(g, a.playerId),
  revive: (g, a) => E.hostRevive(g, a.playerId),
  set_role: (g, a) => E.assignSpecialRole(g, a.role, a.playerId ?? null),
  give_card: (g, a) => {
    const p = g.players.find((x) => x.id === a.playerId);
    if (!p) throw new GameError('Nie ma takiego gracza.');
    E.giveCard(g, p, a.card);
  },
  end_game: (g, a) => E.endGame(g, a.winner ?? null),
  announce: (g, a) => E.announce(g, a.text),
  set_host: (g, a) => E.setHost(g, a.playerId, a.isHost),
  new_game: (g) => E.newGame(g),
  auto_settings: (g, a) => updateAutoSettings(g, a.settings),
  auto_skip: (g) => autopilotTick(g, { force: true }),
};

/**
 * What a host who also plays may do from the player app. Only actions that reveal nothing secret
 * and don't let them tip the game: lobby, autopilot, skipping a countdown, announcements, aborting.
 */
const HOST_ACTIONS = {
  start: ADMIN_ACTIONS.start,
  settings: ADMIN_ACTIONS.settings,
  kick: ADMIN_ACTIONS.kick,
  auto_settings: ADMIN_ACTIONS.auto_settings,
  auto_skip: ADMIN_ACTIONS.auto_skip,
  announce: ADMIN_ACTIONS.announce,
  minigame_close: ADMIN_ACTIONS.minigame_close,
  end_game: (g) => E.endGame(g, null),
  new_game: ADMIN_ACTIONS.new_game,
};

io.on('connection', (socket) => {
  socket.on('auth', async (msg = {}, ack = () => {}) => {
    const g = findGame(msg.code);
    if (!g) return ack({ error: 'Nie znaleziono gry.', gone: true });
    if (msg.admin) {
      if (!verifyAdmin(msg.jwt)) return ack({ error: 'Brak autoryzacji.' });
      socket.data = { code: g.code, admin: true };
      socket.join(room(g.code));
      ack({ ok: true });
      return socket.emit('state', adminView(g));
    }
    const p = g.players.find((x) => x.token === msg.token);
    if (!p) return ack({ error: 'Sesja wygasła lub zostałeś usunięty z gry.', gone: true });
    socket.data = { code: g.code, playerId: p.id, visible: msg.visible !== false };
    socket.join(room(g.code));
    ack({ ok: true });
    socket.emit('state', playerView(g, p));
  });

  socket.on('visibility', (visible) => {
    if (socket.data?.playerId) socket.data.visible = !!visible;
  });

  socket.on('push:subscribe', async (sub, ack = () => {}) => {
    const g = findGame(socket.data?.code);
    const p = g?.players.find((x) => x.id === socket.data.playerId);
    if (!p || !sub?.endpoint) return ack({ error: 'Brak sesji.' });
    if (!p.pushSubs.some((s) => s.endpoint === sub.endpoint)) {
      p.pushSubs.push({ endpoint: sub.endpoint, keys: sub.keys });
      if (p.pushSubs.length > 5) p.pushSubs.shift();
      saveGame(g);
    }
    ack({ ok: true });
  });

  socket.on('action', async ({ type, ...payload } = {}, ack = () => {}) => {
    const g = findGame(socket.data?.code);
    const p = g?.players.find((x) => x.id === socket.data.playerId);
    if (!p) return ack({ error: 'Brak sesji – odśwież stronę.' });
    const fn = PLAYER_ACTIONS[type];
    if (!fn) return ack({ error: 'Nieznana akcja.' });
    try {
      const result = fn(g, p, payload);
      ack({ ok: true, result });
      await commit(g);
    } catch (e) {
      if (e instanceof GameError) return ack({ error: e.message });
      console.error(e);
      ack({ error: 'Błąd serwera.' });
    }
  });

  socket.on('host', async ({ type, ...payload } = {}, ack = () => {}) => {
    const g = findGame(socket.data?.code);
    const p = g?.players.find((x) => x.id === socket.data.playerId);
    if (!p?.isHost) return ack({ error: 'Tylko host może to zrobić.' });
    const fn = HOST_ACTIONS[type];
    if (!fn) return ack({ error: 'Nieznana akcja.' });
    try {
      fn(g, payload);
      ack({ ok: true });
      await commit(g);
    } catch (e) {
      if (e instanceof GameError) return ack({ error: e.message });
      console.error(e);
      ack({ error: 'Błąd serwera.' });
    }
  });

  socket.on('admin', async ({ type, ...payload } = {}, ack = () => {}) => {
    const g = findGame(socket.data?.code);
    if (!g || !socket.data.admin) return ack({ error: 'Brak autoryzacji.' });
    const fn = ADMIN_ACTIONS[type];
    if (!fn) return ack({ error: 'Nieznana akcja.' });
    try {
      fn(g, payload);
      ack({ ok: true });
      await commit(g);
    } catch (e) {
      if (e instanceof GameError) return ack({ error: e.message });
      console.error(e);
      ack({ error: 'Błąd serwera.' });
    }
  });
});

/* ------------------------------------------------------------------ */

initPush(process.env);
server.listen(PORT, () => console.log(`🐐 Kozia Mafia server na porcie ${PORT}`));

// Autopilot: every second, move running games whose countdown has run out.
setInterval(() => {
  const now = Date.now();
  for (const g of games.values()) {
    if (g.status !== 'running') continue;
    ensureAuto(g);
    if (!g.settings.auto.enabled && !g.timer) continue;
    if (tick(g, { now })) {
      g.updatedAt = now;
      saveGame(g);
      scheduleBroadcast(g);
    }
  }
}, 1000).unref();

// Abandoned games are dropped from RAM and the database (see GAME_TTL_DAYS).
setInterval(() => cleanupStaleGames().catch((e) => console.error('Błąd sprzątania gier', e)), 6 * 60 * 60 * 1000).unref();

// Render stops the instance with SIGTERM (redeploy, free-tier sleep) – save pending changes first.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.once(sig, async () => {
    console.log(`${sig} – zapisuję gry i kończę…`);
    await flushAll().catch(() => {});
    process.exit(0);
  });
}
initStore(MONGODB_URI); // never throws – retries in the background
