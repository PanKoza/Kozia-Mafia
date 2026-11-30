import mongoose from 'mongoose';

const GameSchema = new mongoose.Schema(
  {
    code: { type: String, unique: true, index: true },
    data: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true, minimize: false }
);
const GameModel = mongoose.model('Game', GameSchema);

/** In-memory game cache, persisted to MongoDB (if configured). */
export const games = new Map();
let useDb = false;
const timers = new Map();

export const dbStatus = () => (useDb ? 'connected' : 'memory-only');

/**
 * Connects to MongoDB without ever crashing the server: on failure it retries in the background.
 * Until connected, games live in memory; once connected, stored games are loaded (in-memory ones win)
 * and everything created in the meantime is persisted.
 */
export async function initStore(uri) {
  if (!uri) {
    console.warn('⚠️  Brak MONGODB_URI – gry będą trzymane tylko w pamięci (znikną po restarcie).');
    return;
  }
  let attempt = 0;
  const tryConnect = async () => {
    attempt += 1;
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
      const docs = await GameModel.find({}).lean();
      let loaded = 0;
      const staleCodes = [];
      for (const d of docs) {
        if (!d.data?.code || games.has(d.code)) continue;
        // Older saves have no updatedAt inside the game – fall back to the document timestamp.
        d.data.updatedAt ??= d.updatedAt ? new Date(d.updatedAt).getTime() : undefined;
        if (isStale(d.data)) {
          staleCodes.push(d.code);
          continue;
        }
        games.set(d.code, d.data);
        loaded += 1;
      }
      useDb = true;
      if (staleCodes.length) {
        await GameModel.deleteMany({ code: { $in: staleCodes } });
        console.log(`🧹 Usunięto z bazy nieaktywne gry: ${staleCodes.join(', ')}`);
      }
      for (const g of games.values()) saveGame(g); // persist games created while offline
      console.log(`✅ MongoDB połączone, wczytano gier: ${loaded}`);
    } catch (e) {
      await mongoose.disconnect().catch(() => {});
      const wait = Math.min(60, 5 * attempt);
      console.error(`❌ Nie można połączyć z MongoDB (próba ${attempt}): ${e.message.split('\n')[0]}`);
      if (/whitelist|SSL|TLS|alert/i.test(e.message))
        console.error('   → Sprawdź w MongoDB Atlas: Network Access → dodaj 0.0.0.0/0 (Render nie ma stałego IP).');
      console.error(`   Ponawiam za ${wait} s. Do tego czasu gry są tylko w pamięci.`);
      setTimeout(tryConnect, wait * 1000);
    }
  };
  await tryConnect();
}

const serializeJson = (g) => JSON.stringify(g, (k, v) => (k.startsWith('_') ? undefined : v));

/**
 * Debounced save of one game: waits for SAVE_DEBOUNCE_MS of quiet, but never longer than SAVE_MAX_WAIT_MS
 * after the first unsaved change. Writes are skipped when nothing changed since the last save.
 */
const SAVE_DEBOUNCE_MS = 1000;
const SAVE_MAX_WAIT_MS = 5000;
const firstDirty = new Map();
const lastSaved = new Map();

export function saveGame(g) {
  if (!useDb) return;
  clearTimeout(timers.get(g.code));
  if (!firstDirty.has(g.code)) firstDirty.set(g.code, Date.now());
  const wait = Math.max(0, Math.min(SAVE_DEBOUNCE_MS, firstDirty.get(g.code) + SAVE_MAX_WAIT_MS - Date.now()));
  timers.set(g.code, setTimeout(() => flushGame(g), wait));
}

async function flushGame(g) {
  timers.delete(g.code);
  firstDirty.delete(g.code);
  if (!games.has(g.code)) return; // deleted in the meantime
  const json = serializeJson(g);
  if (lastSaved.get(g.code) === json) return;
  try {
    await GameModel.updateOne({ code: g.code }, { code: g.code, data: JSON.parse(json) }, { upsert: true });
    lastSaved.set(g.code, json);
  } catch (e) {
    console.error('Błąd zapisu gry', g.code, e.message);
  }
}

/** Saves every pending game right away (used on shutdown, so nothing from the last seconds is lost). */
export async function flushAll() {
  const pending = [...timers.keys()];
  for (const code of pending) clearTimeout(timers.get(code));
  await Promise.all(pending.map((code) => games.get(code) && flushGame(games.get(code))));
}

export async function deleteGame(code) {
  games.delete(code);
  clearTimeout(timers.get(code));
  timers.delete(code);
  firstDirty.delete(code);
  lastSaved.delete(code);
  if (useDb) await GameModel.deleteOne({ code });
}

/* ------------------------------------------------------------------ */
/* Cleanup of abandoned games (keeps RAM and the free DB tier small)   */
/* ------------------------------------------------------------------ */

const DAY = 24 * 60 * 60 * 1000;
const lastActivity = (g) => g.updatedAt || g.createdAt || 0;

/**
 * A game is stale when nobody touched it for GAME_TTL_DAYS (default 14).
 * GAME_TTL_DAYS=0 turns the cleanup off.
 */
export function isStale(g, ttlDays = Number(process.env.GAME_TTL_DAYS ?? 14)) {
  if (!ttlDays) return false;
  return Date.now() - lastActivity(g) > ttlDays * DAY;
}

export async function cleanupStaleGames() {
  const stale = [...games.values()].filter((g) => isStale(g));
  for (const g of stale) await deleteGame(g.code);
  if (stale.length) console.log(`🧹 Usunięto nieaktywne gry: ${stale.map((g) => g.code).join(', ')}`);
}
