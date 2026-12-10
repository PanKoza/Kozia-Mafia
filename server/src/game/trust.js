/* ------------------------------------------------------------------ */
/* KOZI PAKT – gra o zaufaniu i zdradzie (mini-gra z puli)             */
/* ------------------------------------------------------------------ */
// Co rundę losowe pary. Pary są znane od razu, więc jest czas na rozmowy, obietnice i sojusze.
// Potem każdy w tajemnicy wybiera: Współpraca albo Zdrada.
// Wynik swojej pary zna tylko ta para – publicznie podawana jest jedynie liczba zdrad w rundzie,
// więc można kłamać o tym, co się wydarzyło. Sumy punktów są tajne; kartę zwycięzca dostaje w sekrecie.
import { fail, getPlayer, nick, notify, pickRandom, pushFeed, pushInbox, requireAlive, shuffle, topOf } from './util.js';

/** Points for [me, partner] by [myChoice][partnerChoice]. */
export const PAYOFF = {
  coop: { coop: 3, betray: 0 },
  betray: { coop: 5, betray: 1 },
};
export const BYE_POINTS = 2;
export const TRUST_DEFAULT_ROUNDS = 4;

export function initTrust(base, rounds) {
  const totalRounds = Math.max(2, Math.min(8, Number(rounds) || TRUST_DEFAULT_ROUNDS));
  const mg = {
    ...base,
    type: 'trust',
    totalRounds,
    round: 0,
    stage: 'negotiation', // negotiation | deciding | results | finished
    scores: Object.fromEntries(base.participants.map((id) => [id, 0])),
    // One-time "Va banque" token: doubles your points for one round.
    tokens: Object.fromEntries(base.participants.map((id) => [id, true])),
    met: Object.fromEntries(base.participants.map((id) => [id, []])),
    pairs: [],
    byeId: null,
    choices: {},
    doubled: {},
    history: [],
  };
  return mg;
}

/** Random pairing that avoids repeat partners where possible. */
function makePairs(g, mg) {
  const alive = mg.participants.filter((id) => getPlayer(g, id)?.alive);
  let best = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const order = shuffle(alive);
    let bye = null;
    if (order.length % 2 === 1) bye = order.pop();
    const pairs = [];
    let repeats = 0;
    for (let i = 0; i < order.length; i += 2) {
      const [a, b] = [order[i], order[i + 1]];
      if (mg.met[a].includes(b)) repeats += 1;
      pairs.push({ a, b });
    }
    // Prefer someone who hasn't had a bye yet.
    const byePenalty = bye && mg.history.some((h) => h.byeId === bye) ? 1 : 0;
    const cost = repeats * 10 + byePenalty;
    if (!best || cost < best.cost) best = { pairs, bye, cost };
    if (cost === 0) break;
  }
  return best;
}

export function startRound(g, mg) {
  const { pairs, bye } = makePairs(g, mg);
  mg.round += 1;
  mg.pairs = pairs.map((p) => ({ ...p, result: null }));
  mg.byeId = bye;
  for (const { a, b } of pairs) {
    mg.met[a].push(b);
    mg.met[b].push(a);
  }
  mg.choices = {};
  mg.doubled = {};
  mg.stage = 'negotiation';
  const stake = stakeOf(mg);
  pushFeed(
    g,
    `🤝 Kozi Pakt – runda ${mg.round}/${mg.totalRounds}${stake > 1 ? ' (STAWKA x2!)' : ''}. Pary zostały wylosowane – czas na rozmowy.`,
    'minigame'
  );
  for (const { a, b } of pairs) {
    notify(g, a, 'Kozi Pakt', `Twój partner w tej rundzie: ${nick(g, b)}. Dogadajcie się… albo nie.`);
    notify(g, b, 'Kozi Pakt', `Twój partner w tej rundzie: ${nick(g, a)}. Dogadajcie się… albo nie.`);
  }
}

const plural = (n, one, few, many) =>
  n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

const stakeOf = (mg) => (mg.round === mg.totalRounds ? 2 : 1);

export function trustChoose(g, mg, p, { choice, double }) {
  requireAlive(p);
  if (!mg.participants.includes(p.id)) fail('Nie bierzesz udziału w tej mini-grze.');
  if (mg.stage !== 'deciding') fail('Teraz nie podejmuje się decyzji.');
  if (mg.byeId === p.id) fail('W tej rundzie pauzujesz.');
  if (!PAYOFF[choice]) fail('Wybierz: współpraca albo zdrada.');
  const useDouble = !!double;
  if (useDouble && !mg.tokens[p.id] && !mg.doubled[p.id]) fail('Żeton Va banque został już wykorzystany.');
  // Re-deciding is allowed until the round is resolved; the token is only spent on resolve.
  mg.choices[p.id] = choice;
  if (useDouble) mg.doubled[p.id] = true;
  else delete mg.doubled[p.id];
  const deciders = mg.pairs.flatMap(({ a, b }) => [a, b]);
  if (deciders.every((id) => mg.choices[id])) resolveRound(g, mg);
}

function resolveRound(g, mg) {
  const stake = stakeOf(mg);
  let betrayals = 0;
  let mutualTrust = 0;
  for (const pair of mg.pairs) {
    // Undecided = cooperation (milczenie to zgoda).
    const ca = mg.choices[pair.a] ?? 'coop';
    const cb = mg.choices[pair.b] ?? 'coop';
    const pts = (me, ci, cj) => PAYOFF[ci][cj] * stake * (mg.doubled[me] ? 2 : 1);
    const pa = pts(pair.a, ca, cb);
    const pb = pts(pair.b, cb, ca);
    mg.scores[pair.a] += pa;
    mg.scores[pair.b] += pb;
    pair.result = { a: ca, b: cb, pa, pb, doubledA: !!mg.doubled[pair.a], doubledB: !!mg.doubled[pair.b], autoA: !mg.choices[pair.a], autoB: !mg.choices[pair.b] };
    betrayals += (ca === 'betray') + (cb === 'betray');
    if (ca === 'coop' && cb === 'coop') mutualTrust += 1;
    for (const [me, other, mine, theirs, got] of [
      [pair.a, pair.b, ca, cb, pa],
      [pair.b, pair.a, cb, ca, pb],
    ]) {
      const msg =
        mine === 'coop' && theirs === 'coop'
          ? `🤝 Ty i ${nick(g, other)} dotrzymaliście słowa.`
          : mine === 'coop'
            ? `🔪 ${nick(g, other)} Cię zdradził(a)!`
            : theirs === 'coop'
              ? `🔪 Zdradziłeś ${nick(g, other)}, który(a) Ci zaufał(a).`
              : `💀 Zdradziliście się nawzajem z ${nick(g, other)}.`;
      pushInbox(getPlayer(g, me), `Kozi Pakt, runda ${mg.round}: ${msg} +${got} pkt (razem: ${mg.scores[me]}).`, mine === 'coop' && theirs === 'betray' ? 'danger' : 'info');
    }
  }
  if (mg.byeId) {
    mg.scores[mg.byeId] += BYE_POINTS * stake;
    pushInbox(getPlayer(g, mg.byeId), `Kozi Pakt, runda ${mg.round}: pauza, +${BYE_POINTS * stake} pkt.`, 'info');
  }
  for (const id of Object.keys(mg.doubled)) mg.tokens[id] = false;
  mg.history.push({ round: mg.round, stake, pairs: mg.pairs, byeId: mg.byeId, betrayals, mutualTrust });
  mg.stage = 'results';
  const betrayTxt = betrayals ? `${betrayals} ${plural(betrayals, 'zdrada', 'zdrady', 'zdrad')}` : 'ani jednej zdrady';
  const trustTxt = `${mutualTrust} ${plural(mutualTrust, 'para dotrzymała', 'pary dotrzymały', 'par dotrzymało')} słowa`;
  pushFeed(g, `🤝 Kozi Pakt – runda ${mg.round}: ${betrayTxt}, ${trustTxt}. Kto kłamie?`, 'minigame');
}

/** Host "next step". Returns the winner id once the game ends (caller hands out the reward). */
export function trustAdvance(g, mg) {
  if (mg.stage === 'negotiation') {
    mg.stage = 'deciding';
    pushFeed(g, `🤫 Kozi Pakt – runda ${mg.round}: czas na tajne decyzje!`, 'minigame');
    notify(g, 'all', 'Kozi Pakt', 'Współpraca czy zdrada? Zdecyduj w aplikacji.');
    return;
  }
  if (mg.stage === 'deciding') return resolveRound(g, mg);
  if (mg.stage === 'results') {
    if (mg.round < mg.totalRounds) return startRound(g, mg);
    const top = topOf(mg.scores);
    mg.winnerId = top.length ? pickRandom(top) : null;
    mg.stage = 'finished';
    return mg.winnerId;
  }
  fail('Mini-gra zakończona – zamknij ją.');
}
