/* ------------------------------------------------------------------ */
/* WYŚCIG – mini-gra z puli (o rolę albo kartę)                        */
/* ------------------------------------------------------------------ */
import { randomInt } from 'crypto';
import { fail, getPlayer, nick, notify, pushFeed, pushInbox, requireAlive, shuffle } from './util.js';

export const ANIMALS = ['dog', 'horse', 'turtle', 'hare', 'eagle'];
export const ANIMAL_NAMES = { dog: 'Pies', horse: 'Koń', turtle: 'Żółw', hare: 'Zając', eagle: 'Orzeł' };
const A = (a) => ANIMAL_NAMES[a];

/** Start → 7 fields → finish (short track, so the race ends in a few rounds). An animal finishes when its position exceeds the last field. */
export const RACE_FIELDS = 7;
export const RACE_DRAW = 3;

export function initRace(base) {
  return {
    ...base,
    stage: 'betting', // betting | turns | round_result | nomination | finished
    round: 0,
    bets: {},
    pool: null,
    roundPool: null,
    positions: Object.fromEntries(ANIMALS.map((a) => [a, 0])),
    ranking: Object.fromEntries(base.participants.map((id) => [id, 0])),
    order: [],
    turnIdx: 0,
    turn: null,
    board: emptyBoard(),
    passedId: null,
    log: [],
    final: null,
  };
}

const emptyBoard = () => ({ 1: {}, 2: {}, 3: {} });

/* ------------------------------ betting ----------------------------- */

export function raceBet(mg, p, animals) {
  if (mg.stage !== 'betting') fail('Obstawianie jest już zamknięte.');
  const pick = Array.isArray(animals) ? [...new Set(animals)] : [];
  if (pick.length !== 2 || !pick.every((a) => ANIMALS.includes(a))) fail('Wybierz dokładnie dwa różne zwierzęta.');
  mg.bets[p.id] = pick;
}

function closeBetting(g, mg) {
  for (const id of mg.participants) if (!mg.bets[id]) mg.bets[id] = shuffle(ANIMALS).slice(0, 2);
  // Every player holds one token of each animal; the 3 not bet on go to the movement pool.
  mg.pool = Object.fromEntries(ANIMALS.map((a) => [a, mg.participants.filter((id) => !mg.bets[id].includes(a)).length]));
  pushFeed(g, `🏇 Wyścig: zakłady zamknięte! W puli ruchu: ${ANIMALS.map((a) => `${A(a)} ${mg.pool[a]}`).join(', ')}.`, 'minigame');
  startRound(g, mg, 1);
}

/* ------------------------------ rounds ------------------------------ */

function startRound(g, mg, n) {
  // Random order every round; whoever passed last round moves last.
  let order = shuffle(mg.participants.filter((id) => getPlayer(g, id)?.alive));
  if (mg.passedId && order.includes(mg.passedId)) order = [...order.filter((id) => id !== mg.passedId), mg.passedId];
  mg.order = order;
  mg.round = n;
  mg.passedId = null;
  mg.board = emptyBoard();
  mg.roundPool = { ...mg.pool };
  mg.turnIdx = 0;
  mg.stage = 'turns';
  setTurn(g, mg);
  pushFeed(g, `🏇 Wyścig – runda ${n}. Wylosowana kolejność: ${mg.order.map((id) => nick(g, id)).join(' → ')}.`, 'minigame');
}

function setTurn(g, mg) {
  const id = mg.order[mg.turnIdx];
  mg.turn = { playerId: id, step: 'decide', drawn: null };
  notify(g, id, 'Wyścig: Twoja tura!', 'Pobierz żetony albo spasuj.');
}

function nextTurn(g, mg) {
  mg.turnIdx += 1;
  if (mg.turnIdx >= mg.order.length) return resolveRound(g, mg);
  setTurn(g, mg);
}

function requireTurn(mg, p, step) {
  requireAlive(p);
  if (mg.stage !== 'turns' || mg.turn?.playerId !== p.id) fail('To nie Twoja tura.');
  if (step && mg.turn.step !== step) fail('Teraz nie możesz tego zrobić.');
  return mg.turn;
}

export function raceDraw(g, mg, p) {
  const turn = requireTurn(mg, p, 'decide');
  const bag = ANIMALS.flatMap((a) => Array(mg.roundPool[a]).fill(a));
  const drawn = [];
  for (let i = 0; i < RACE_DRAW && bag.length; i++) drawn.push(bag.splice(randomInt(bag.length), 1)[0]);
  for (const a of drawn) mg.roundPool[a] -= 1;
  if (!drawn.length) {
    pushFeed(g, `🏇 ${p.nick}: pula jest pusta – brak żetonów do pobrania.`, 'minigame');
    return nextTurn(g, mg);
  }
  turn.drawn = drawn;
  turn.step = 'placing';
}

export function racePlace(g, mg, p, fields) {
  const turn = requireTurn(mg, p, 'placing');
  if (!Array.isArray(fields) || fields.length !== turn.drawn.length) fail('Rozłóż wszystkie pobrane żetony.');
  const clean = fields.map(Number);
  if (!clean.every((f) => [1, 2, 3].includes(f))) fail('Żetony kładzie się na polach 1, 2 lub 3.');
  turn.drawn.forEach((a, i) => {
    const field = mg.board[clean[i]];
    field[a] = (field[a] || 0) + 1;
  });
  nextTurn(g, mg);
}

export function racePass(g, mg, p) {
  requireTurn(mg, p, 'decide');
  if (mg.passedId) fail(`W tej rundzie spasował(a) już ${nick(g, mg.passedId)}.`);
  mg.passedId = p.id;
  pushFeed(g, `🏇 ${p.nick} rezygnuje z żetonów – w następnej rundzie ruszy się jako ostatni(a).`, 'minigame');
  nextTurn(g, mg);
}

/* ---------------------------- resolution ---------------------------- */

/** Animal with the highest count that no other animal shares; null if none. */
export function uniqueHighest(counts) {
  const entries = Object.entries(counts).filter(([, n]) => n > 0);
  const freq = {};
  for (const [, n] of entries) freq[n] = (freq[n] || 0) + 1;
  const unique = entries.filter(([, n]) => freq[n] === 1);
  if (!unique.length) return null;
  unique.sort((a, b) => b[1] - a[1]);
  return unique[0][0];
}

function resolveRound(g, mg) {
  const fields = [];
  for (const f of [1, 2, 3]) {
    const counts = mg.board[f];
    const winner = uniqueHighest(counts);
    if (winner) mg.positions[winner] += f;
    fields.push({ field: f, counts: { ...counts }, winner, moved: winner ? f : 0 });
  }
  mg.log.push({ round: mg.round, fields, positions: { ...mg.positions } });
  mg.turn = null;
  const moves = fields.filter((x) => x.winner).map((x) => `${A(x.winner)} +${x.moved}`);
  pushFeed(g, `🏇 Wyścig – runda ${mg.round}: ${moves.length ? moves.join(', ') : 'nikt się nie ruszył'}.`, 'minigame');

  if (ANIMALS.some((a) => mg.positions[a] > RACE_FIELDS)) return finishRace(g, mg);
  mg.stage = 'round_result';
}

function finishRace(g, mg) {
  // Final order: furthest first; ties broken randomly.
  const standings = shuffle(ANIMALS).sort((a, b) => mg.positions[b] - mg.positions[a]);
  const place = Object.fromEntries(standings.map((a, i) => [a, i + 1]));
  const PTS = { 1: 3, 2: 2, 3: 1 };
  const points = {};
  const immunity = [];
  for (const id of mg.participants) {
    const [a, b] = mg.bets[id];
    let pts = (PTS[place[a]] || 0) + (PTS[place[b]] || 0);
    if (place[a] <= 3 && place[b] <= 3) pts += 1;
    points[id] = pts;
    mg.ranking[id] += pts;
    const p = getPlayer(g, id);
    if (place[a] <= 2 && place[b] <= 2 && p?.alive) {
      immunity.push(id);
      p.effects.immunity = true;
      pushInbox(p, '🛡️ Twoje zwierzęta zajęły 1. i 2. miejsce – masz immunitet w najbliższych obradach miasta!', 'success');
    }
    if (p) pushInbox(p, `🏇 Wyścig: Twoje zwierzęta (${A(a)}, ${A(b)}) dały Ci ${pts} pkt.`, 'info');
  }
  const low = Math.min(...mg.participants.map((id) => mg.ranking[id]));
  const candidates = mg.participants.filter((id) => mg.ranking[id] === low);
  mg.final = { standings, points, immunity, candidates };

  pushFeed(g, `🏁 Wyścig zakończony! ${standings.map((a, i) => `${i + 1}. ${A(a)}`).join(', ')}.`, 'minigame');
  if (immunity.length) pushFeed(g, `🛡️ Trafione 1. i 2. miejsce – immunitet: ${immunity.map((id) => nick(g, id)).join(', ')}.`, 'minigame');
  pushFeed(g, `⚠️ Najmniej punktów – kandydat do eliminacji: ${candidates.map((id) => nick(g, id)).join(', ')}.`, 'minigame');
  // The caller (minigames.js) sees mg.final and declares the winner → reward.
  mg.stage = 'round_result';
}

/* ------------------------------ host ------------------------------- */

/** Host "next step" for the race. */
export function raceAdvance(g, mg) {
  if (mg.stage === 'betting') return closeBetting(g, mg);
  if (mg.stage === 'turns') {
    // Skip a stalling player: drawn tokens go back to the round pool.
    const p = getPlayer(g, mg.turn.playerId);
    if (mg.turn.step === 'placing') for (const a of mg.turn.drawn) mg.roundPool[a] += 1;
    pushFeed(g, `🏇 Host pomija turę gracza ${p?.nick ?? '?'}.`, 'minigame');
    return nextTurn(g, mg);
  }
  if (mg.stage === 'round_result') return startRound(g, mg, mg.round + 1);
  if (mg.stage === 'nomination') fail('Czekamy na nominację zwycięzcy (lub nominuj za niego).');
  fail('Mini-gra zakończona – zamknij ją.');
}
