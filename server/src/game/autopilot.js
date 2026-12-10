/* ------------------------------------------------------------------ */
/* AUTOPILOT – automatyczny postęp gry                                 */
/* ------------------------------------------------------------------ */
// Serwer sam przełącza fazy (dzień → mini-gra → obrady → noc → dzień…) i etapy mini-gier.
// Każdy krok ma licznik czasu (g.timer), który widzą wszyscy gracze. Gdy wszyscy już zdecydowali
// (np. oddali głosy), licznik skraca się do kilku sekund. Host może w każdej chwili pominąć licznik
// albo wyłączyć autopilota i prowadzić grę ręcznie.
import { AUTO_DEFAULTS, CARDS, GAMES, SPECIAL_ROLES } from './constants.js';
import * as E from './engine.js';
import * as M from './minigames.js';
import { handInProgress } from './poker.js';
import { alivePlayers, fail, GameError, getPlayer, nick, pickRandom, pushFeed, topOf } from './util.js';

const LIMITS = {
  perDay: [0, 3],
  morning: [5, 1800],
  discussion: [10, 3600],
  vote: [15, 1800],
  voteResult: [5, 300],
  night: [15, 1800],
  negotiation: [10, 1800],
  decision: [10, 600],
  result: [3, 120],
  turn: [10, 300],
  skill: [30, 900],
  casino: [60, 3600],
  nomination: [15, 600],
  intro: [0, 180],
};

export { AUTO_DEFAULTS };
export const AUTO_GAMES = AUTO_DEFAULTS.games;
export const AUTO_REWARDS = AUTO_DEFAULTS.rewards;

/** Wspólny czas "wszyscy zdecydowali – za chwilę dalej". */
export const GRACE_MS = 8000;

/** Games saved before the autopilot existed get defaults – but stay manual, so a running party isn't surprised. */
export function ensureAuto(g) {
  if (!g.settings.auto) g.settings.auto = { ...AUTO_DEFAULTS, enabled: false };
  const s = g.settings.auto;
  // Saves from before the game pool: `games` listed rewards (war/market/race + cards) – migrate to the pool.
  if (Array.isArray(s.games) && !s.rewards) {
    const legacy = s.games;
    s.rewards = AUTO_REWARDS.filter((r) => legacy.includes(r) || (r === 'sheriff' && legacy.includes('war')) || (r === 'bodyguard' && legacy.includes('market')));
    s.games = [...AUTO_GAMES];
  }
  for (const [k, v] of Object.entries(AUTO_DEFAULTS)) s[k] ??= Array.isArray(v) ? [...v] : v;
  s.games = s.games.filter((k) => GAMES[k]);
  if (!s.games.length) s.games = [...AUTO_GAMES];
  // Minigame saved before the pool: war/market/race had no `game`; the Medic role no longer exists.
  if (g.minigame) {
    g.minigame.game ??= g.minigame.type;
    if (g.minigame.rewardRole && !SPECIAL_ROLES[g.minigame.rewardRole]) g.minigame = null;
  }
  g.timer ??= null;
  return g.settings.auto;
}

export function updateAutoSettings(g, patch = {}) {
  const s = ensureAuto(g);
  for (const [k, [min, max]] of Object.entries(LIMITS)) {
    if (patch[k] === undefined) continue;
    const v = Math.round(Number(patch[k]));
    if (!Number.isFinite(v)) fail('Nieprawidłowa wartość.');
    s[k] = Math.max(min, Math.min(max, v));
  }
  if (Array.isArray(patch.games)) {
    const games = AUTO_GAMES.filter((x) => patch.games.includes(x));
    if (!games.length) fail('Zostaw w puli przynajmniej jedną mini-grę.');
    s.games = games;
  }
  if (Array.isArray(patch.rewards)) s.rewards = AUTO_REWARDS.filter((x) => patch.rewards.includes(x));
  if (patch.enabled !== undefined && !!patch.enabled !== s.enabled) {
    s.enabled = !!patch.enabled;
    // Fresh timers after (re)enabling – nothing should fire instantly because of a stale deadline.
    g.timer = null;
    if (g.minigame) delete g.minigame.endsAt;
  }
  // New durations apply to the current step right away.
  if (g.timer && Object.keys(patch).some((k) => LIMITS[k])) g.timer = null;
}

/* ------------------------------------------------------------------ */
/* Choosing the next minigame                                          */
/* ------------------------------------------------------------------ */

/**
 * What can still be played for: unassigned roles first, then unclaimed cards.
 * The game itself is drawn from the pool when the minigame starts.
 */
export function minigameCandidates(g, s = ensureAuto(g)) {
  const roles = roleCandidates(g, s);
  return roles.length ? roles : Object.keys(CARDS)
    .filter((c) => s.rewards.includes(c) && !g.awardedCards.includes(c))
    .map((card) => ({ card }));
}

/** Special roles nobody holds (and the autopilot may play for). */
export function roleCandidates(g, s = ensureAuto(g)) {
  return Object.entries(SPECIAL_ROLES)
    .filter(([k, r]) => s.rewards.includes(k) && !g[r.field])
    .map(([rewardRole]) => ({ rewardRole }));
}

/* ------------------------------------------------------------------ */
/* The plan: what happens next and when                               */
/* ------------------------------------------------------------------ */

/**
 * Returns the next automatic step for the game, or null when nothing is scheduled:
 * { key, sec, label, run, done?, main? }
 *  - key: identifies the step; a new key starts a new countdown
 *  - done: everyone has acted → countdown shortened to GRACE_MS
 *  - main: { at, label } – overall deadline shown instead (poker table), the step is shown as a sub-timer
 */
export function nextStep(g, now = Date.now()) {
  if (g.status !== 'running') return null;
  const s = ensureAuto(g);
  if (g.minigame) return minigameStep(g, g.minigame, s, now);

  if (g.phase === 'city_vote' && g.vote) {
    const done = alivePlayers(g).every((p) => g.vote.votes[p.id]);
    return { key: `vote:${g.day}`, sec: s.vote, done, label: 'Koniec głosowania', run: () => E.endCityVote(g) };
  }

  if (g.phase === 'night' && g.night) {
    const mafia = alivePlayers(g).filter((p) => p.role === 'mafia');
    const votes = g.night.votes;
    const tally = {};
    for (const m of mafia) if (votes[m.id] && getPlayer(g, votes[m.id])?.alive) tally[votes[m.id]] = (tally[votes[m.id]] || 0) + 1;
    const agreed = mafia.every((m) => tally[votes[m.id]]) && topOf(tally).length === 1;
    const guard = g.bodyguardId && getPlayer(g, g.bodyguardId)?.alive;
    const done = agreed && (!guard || !!g.night.protectId);
    return { key: `night:${g.day}`, sec: s.night, done, label: 'Świt', run: () => E.endNight(g) };
  }

  if (g.phase === 'day') {
    if (g.lastVote?.day === g.day)
      return { key: `dusk:${g.day}`, sec: s.voteResult, label: 'Zapada noc', run: () => E.startNight(g) };
    const today = (g.minigameHistory || []).filter((h) => h.day === g.day);
    const played = today.length;

    // Opening: day 1 = one role game → first night (no city vote); day 2 = the next role game → city vote.
    // Roles go in a fixed order (Bodyguard first – the first night already has protection, then Sheriff).
    // A role game the host aborted today isn't restarted over and over.
    const roleGameToday = today.some((h) => h.rewardRole);
    const nextRole = () => roleCandidates(g, s)[0];
    const roleStep = (sec) => ({
      key: `day:${g.day}:role`,
      sec,
      label: 'Mini-gra o rolę',
      run: () => {
        const opt = nextRole();
        if (!opt) fail('Wszystkie role są już rozdane.');
        M.startMinigame(g, opt);
      },
    });
    if (g.day === 1) {
      if (!roleGameToday && nextRole()) return roleStep(s.morning);
      return { key: 'day:1:night', sec: played ? s.result : s.morning, label: 'Pierwsza noc', run: () => E.startNight(g) };
    }
    if (g.day === 2 && !roleGameToday && nextRole()) return roleStep(s.morning);
    if (g.day === 2 && roleGameToday)
      return { key: 'day:2:talk', sec: s.discussion, label: 'Obrady miasta', run: () => E.startCityVote(g) };

    // Next days: night is over → morning minigame(s) → discussion → city vote → night.
    if (played < s.perDay && minigameCandidates(g, s).length)
      return {
        key: `day:${g.day}:mg${played}`,
        sec: s.morning,
        label: 'Mini-gra',
        run: () => {
          const options = minigameCandidates(g, s);
          if (!options.length) fail('Brak mini-gier do rozegrania.');
          M.startMinigame(g, pickRandom(options));
        },
      };
    return { key: `day:${g.day}:talk`, sec: s.discussion, label: 'Obrady miasta', run: () => E.startCityVote(g) };
  }
  return null;
}

function minigameStep(g, mg, s, now) {
  const base = `mg:${mg.id}:${mg.stage}:${mg.round ?? 0}`;
  const adv = () => M.advanceMinigame(g);
  const alive = (id) => getPlayer(g, id)?.alive;

  if (mg.stage === 'finished') return { key: base, sec: s.result, label: 'Koniec mini-gry', run: () => M.closeMinigame(g) };
  if (mg.stage === 'nomination')
    // No decision in time → the winner nominates themself.
    return { key: base, sec: s.nomination, label: 'Nominacja', noReady: true, run: () => M.hostNominate(g, mg.winnerId) };

  // Everyone watches the animated rules first; the game's own countdowns start afterwards.
  if (mg.introDone === false) {
    if (!s.intro) mg.introDone = true;
    else return { key: `mg:${mg.id}:intro`, sec: s.intro, label: 'Zasady mini-gry', run: () => (mg.introDone = true) };
  }

  const lastRound = mg.round >= mg.totalRounds;

  if (mg.type === 'war') {
    if (mg.stage === 'negotiation') return { key: base, sec: s.negotiation, label: 'Pierwsza runda', run: adv };
    if (mg.stage === 'round') return { key: base, sec: s.decision, label: 'Koniec rundy', run: adv };
    if (mg.stage === 'round_result') return { key: base, sec: s.result, label: lastRound ? 'Zwycięzca' : 'Następna runda', run: adv };
  }

  if (mg.type === 'market') {
    if (mg.stage === 'negotiation') return { key: base, sec: s.negotiation, label: 'Ustalanie cen', run: adv };
    if (mg.stage === 'pricing') {
      const done = mg.participants.filter(alive).every((id) => mg.prices[id]);
      return { key: base, sec: s.decision, done, label: 'Wyniki rundy', run: adv };
    }
    if (mg.stage === 'results') return { key: base, sec: s.result * 2, label: lastRound ? 'Zwycięzca' : 'Następna runda', run: adv };
  }

  if (mg.type === 'trust') {
    if (mg.stage === 'negotiation') return { key: base, sec: s.negotiation, label: 'Tajne decyzje', run: adv };
    if (mg.stage === 'deciding') return { key: base, sec: s.decision, label: 'Wyniki rundy', run: adv };
    if (mg.stage === 'results') return { key: base, sec: s.result, label: lastRound ? 'Koniec gry' : 'Następna runda', run: adv };
  }

  if (mg.type === 'race') {
    if (mg.stage === 'betting') {
      const done = mg.participants.filter(alive).every((id) => mg.bets[id]);
      return { key: base, sec: s.decision, done, label: 'Start wyścigu', run: adv };
    }
    if (mg.stage === 'turns' && mg.turn)
      return { key: `${base}:${mg.turnIdx}:${mg.turn.playerId}`, sec: s.turn, label: `Tura: ${nick(g, mg.turn.playerId)}`, noReady: true, run: () => autoRaceTurn(g, mg) };
    if (mg.stage === 'round_result') return { key: base, sec: s.result, label: 'Następna runda', run: adv };
  }

  if (mg.type === 'skill' && mg.stage === 'playing') {
    if (mg.game === 'poker') return pokerStep(g, mg, s, now, base);
    if (mg.game === 'blackjack') {
      const broke = mg.participants.every((id) => !alive(id) || (mg.bj[id].chips < 1 && mg.bj[id].hand?.status !== 'playing'));
      return { key: base, sec: s.casino, done: broke, label: 'Zamknięcie kasyna', run: adv };
    }
    const done = mg.participants.filter(alive).every((id) => mg.scores[id] !== undefined);
    return { key: base, sec: s.skill, done, label: 'Koniec gry', run: adv };
  }
  return null;
}

/** A player who ran out of time still moves (random fields) – skipping would freeze the race when nobody plays. */
function autoRaceTurn(g, mg) {
  const p = getPlayer(g, mg.turn.playerId);
  if (!p?.alive) return M.advanceMinigame(g);
  pushFeed(g, `⏱️ ${p.nick} nie zdążył(a) – żetony rozłożone losowo.`, 'minigame');
  if (mg.turn.step === 'decide') M.raceAction(g, p, { move: 'draw' });
  if (mg.turn?.playerId === p.id && mg.turn.step === 'placing')
    M.raceAction(g, p, { move: 'place', fields: mg.turn.drawn.map(() => pickRandom([1, 2, 3])) });
}

function pokerStep(g, mg, s, now, base) {
  const pk = mg.poker;
  mg.endsAt ??= now + s.casino * 1000;
  const main = { at: mg.endsAt, label: 'Zamknięcie stołu' };
  const finish = { key: `${base}:end`, sec: 0, label: 'Zamknięcie stołu', noReady: true, run: () => M.advanceMinigame(g) };
  if (now >= mg.endsAt) return finish;
  const h = pk.hand;
  if (!handInProgress(pk)) {
    if (pk.seats.filter((id) => pk.chips[id] > 0).length < 2) return { ...finish, sec: s.result };
    return { key: `${base}:h${pk.handNo}:next`, sec: Math.min(s.result, 10), label: 'Następne rozdanie', noReady: true, main, run: () => M.pokerHost(g, 'next') };
  }
  if (h.toAct)
    return { key: `${base}:h${pk.handNo}:${h.street}:${h.toAct}`, sec: s.turn, label: `Ruch: ${nick(g, h.toAct)}`, noReady: true, main, run: () => M.pokerHost(g, 'force') };
  return null;
}

/* ------------------------------------------------------------------ */
/* Tick                                                                */
/* ------------------------------------------------------------------ */

/**
 * Moves the game forward when the current countdown has run out.
 * force = run the current step now (host's "Dalej"), works also with the autopilot off.
 * Returns true when the game state changed (→ save + broadcast).
 */
export function autopilotTick(g, { now = Date.now(), force = false, depth = 0 } = {}) {
  const s = ensureAuto(g);
  if (!s.enabled && !force) {
    if (!g.timer) return false;
    g.timer = null;
    return true;
  }
  const st = nextStep(g, now);
  if (!st) {
    if (force) fail('Teraz nie ma czego pominąć.');
    if (!g.timer) return false;
    g.timer = null;
    return true;
  }

  let changed = false;
  if (g.timer?.key !== st.key) {
    g.timer = { key: st.key, deadline: now + st.sec * 1000, label: st.label, early: false };
    changed = true;
  }
  const t = g.timer;
  if (t.label !== st.label) {
    t.label = st.label;
    changed = true;
  }
  if ((t.main?.at ?? null) !== (st.main?.at ?? null)) {
    t.main = st.main ?? null;
    changed = true;
  }
  // "Gotowy" – when every player who takes part has pressed it, the countdown ends right away.
  t.readyable = !st.noReady;
  t.ready ??= [];
  const voters = readyVoters(g);
  const allReady = t.readyable && voters.length > 0 && voters.every((id) => t.ready.includes(id));
  if (allReady && !t.allReady) {
    t.allReady = true;
    pushFeed(g, '✅ Wszyscy gotowi – idziemy dalej.', 'info');
  }
  if (st.done && t.deadline > now + GRACE_MS) {
    t.deadline = now + GRACE_MS;
    t.early = true;
    changed = true;
  }
  if (!force && !allReady && now < t.deadline) return changed;

  try {
    st.run();
  } catch (e) {
    if (!(e instanceof GameError)) throw e;
    if (force) throw e;
    // Shouldn't happen – retry a bit later instead of spinning every second.
    console.warn(`Autopilot ${g.code} (${st.key}): ${e.message}`);
    t.deadline = now + 15000;
    return true;
  }
  g.timer = null;
  // Schedule the next step right away (so clients get its countdown in the same broadcast).
  if (s.enabled && depth < 5) autopilotTick(g, { now, depth: depth + 1 });
  return true;
}

/** Who counts for "everyone ready": the minigame's living participants, otherwise all living players. */
export function readyVoters(g) {
  const ids = g.minigame ? g.minigame.participants : g.players.map((p) => p.id);
  return ids.filter((id) => getPlayer(g, id)?.alive);
}

/** Player toggles "Gotowy" for the current countdown. */
export function setReady(g, p, ready = true) {
  const t = g.timer;
  if (g.status !== 'running' || !t) fail('Teraz nie ma odliczania.');
  if (!t.readyable) fail('Na tym etapie czeka się na ruch konkretnej osoby.');
  if (!readyVoters(g).includes(p.id)) fail('Nie bierzesz udziału w tym etapie.');
  t.ready ??= [];
  t.ready = t.ready.filter((id) => id !== p.id);
  if (ready) t.ready.push(p.id);
}

/** Player/admin-safe description of the countdown (+ "ready" state of the viewer, if given). */
export function timerView(g, viewer = null) {
  const t = g.timer;
  if (!t) return null;
  const base = t.main
    ? { deadline: t.main.at, label: t.main.label, sub: { deadline: t.deadline, label: t.label } }
    : { deadline: t.deadline, label: t.label, early: !!t.early };
  if (!t.readyable) return base;
  const voters = readyVoters(g);
  const ready = (t.ready ?? []).filter((id) => voters.includes(id));
  return {
    ...base,
    ready: { count: ready.length, total: voters.length, me: viewer ? ready.includes(viewer.id) : false, canVote: !!viewer && voters.includes(viewer.id) },
  };
}
