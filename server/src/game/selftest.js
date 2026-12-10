// Quick engine self-test: node src/game/selftest.js
import assert from 'assert/strict';
import * as E from './engine.js';
import * as M from './minigames.js';
import { playerView, adminView } from './views.js';
import * as BJ from './blackjack.js';
import * as R from './race.js';

const g = E.createGame({ name: 'Test', mafiaCount: 2 }, new Set());
const names = ['Ala', 'Bartek', 'Celina', 'Darek', 'Ewa', 'Franek', 'Gosia'];
for (const n of names) E.addPlayer(g, n);
assert.throws(() => E.addPlayer(g, 'ala'), /zajęty/);
E.startGame(g);
assert.equal(g.players.filter((p) => p.role === 'mafia').length, 2);

const mafia = g.players.filter((p) => p.role === 'mafia');
const cits = g.players.filter((p) => p.role === 'citizen');

// Views hide roles
const cv = playerView(g, cits[0]);
assert.ok(cv.players.every((p) => p.role === null));
const mv = playerView(g, mafia[0]);
assert.equal(mv.players.filter((p) => p.role === 'mafia').length, 2);
assert.ok(!JSON.stringify(cv).includes('token'));

// Skill game (client-scored) → card
M.startMinigame(g, { game: 'targets', card: 'shield' });
M.skillSubmit(g, cits[1], 12);
M.skillSubmit(g, cits[2], 9);
assert.throws(() => M.skillSubmit(g, cits[1], 100), /jedną próbę/);
M.advanceMinigame(g);
assert.equal(g.minigame.winnerId, cits[1].id);
M.closeMinigame(g);

// Kieszonkowiec → steal card; stealing moves the shield card from cits[1]
M.startMinigame(g, { game: 'pickpocket', card: 'steal' });
M.skillSubmit(g, cits[2], 9999); // clamped to 500
M.skillSubmit(g, cits[0], 320);
M.advanceMinigame(g);
assert.equal(g.minigame.winnerId, cits[2].id);
M.closeMinigame(g);
const stealCard = cits[2].cards.find((c) => c.type === 'steal');
assert.throws(() => E.useCard(g, cits[2], stealCard.id, cits[2].id));
const loot = E.useCard(g, cits[2], stealCard.id, cits[1].id);
assert.equal(loot.stolenType, 'shield');
assert.ok(!cits[1].cards.some((c) => c.type === 'shield'));
assert.ok(cits[2].cards.some((c) => c.type === 'shield' && !c.used));
// give it back so the rest of the test is unaffected
cits[1].cards.push(...cits[2].cards.filter((c) => c.type === 'shield'));
cits[2].cards = cits[2].cards.filter((c) => c.type !== 'shield');

// Blackjack → immunity card
assert.equal(BJ.handValue([{ r: 1 }, { r: 13 }]), 21);
assert.equal(BJ.handValue([{ r: 1 }, { r: 1 }, { r: 9 }]), 21);
assert.equal(BJ.handValue([{ r: 10 }, { r: 6 }, { r: 1 }, { r: 9 }]), 26);
M.startMinigame(g, { game: 'blackjack', card: 'immunity' });
const bjSeat = g.minigame.bj[cits[0].id];
assert.equal(bjSeat.chips, 100);
assert.throws(() => M.blackjackAction(g, cits[0], { move: 'deal', bet: 500 }), /tylu żetonów/);
assert.throws(() => M.blackjackAction(g, cits[0], { move: 'hit' }), /postaw zakład/);
for (let i = 0; i < 40 && bjSeat.chips >= 5; i++) {
  const before = bjSeat.chips;
  M.blackjackAction(g, cits[0], { move: 'deal', bet: 5 });
  while (bjSeat.hand.status === 'playing') M.blackjackAction(g, cits[0], { move: BJ.handValue(bjSeat.hand.player) < 15 ? 'hit' : 'stand' });
  const delta = bjSeat.chips - before;
  assert.ok([-5, 0, 5, 7].includes(delta), `nieoczekiwany wynik rozdania: ${delta}`);
  const pv = playerView(g, cits[0]).minigame.bj;
  assert.equal(pv.chips, bjSeat.chips);
}
// open hand gets refunded when host ends; force a known winner
if (bjSeat.chips >= 5) M.blackjackAction(g, cits[0], { move: 'deal', bet: 5 });
const hidden = playerView(g, cits[0]).minigame.bj.hand;
if (hidden.status === 'playing') assert.equal(hidden.dealer[1], null);
bjSeat.chips += 1000;
M.advanceMinigame(g);
assert.equal(g.minigame.winnerId, cits[0].id);
assert.ok(cits[0].cards.some((c) => c.type === 'immunity'));
M.closeMinigame(g);
assert.throws(() => M.startMinigame(g, { card: 'immunity' }), /już zdobyta/);

// Poker → double vote card
M.startMinigame(g, { game: 'poker', card: 'double_vote' });
const pk = g.minigame.poker;
assert.equal(pk.handNo, 1);
const actor = g.players.find((x) => x.id === pk.hand.toAct);
assert.throws(() => M.pokerAction(g, g.players.find((x) => x.id !== actor.id && pk.hand.inHand.includes(x.id)), { move: 'fold' }), /nie Twoja kolej/);
M.pokerAction(g, actor, { move: 'raise', amount: 100 });
while (!pk.hand.over) M.pokerHost(g, 'force');
assert.ok(pk.hand.results.winners.length >= 1);
M.pokerAction(g, actor, { move: 'next' });
assert.equal(pk.handNo, 2);
assert.equal(Object.values(g.minigame.scores).reduce((a, b) => a + b, 0), g.players.length * 1000);
const pview = playerView(g, cits[3]).minigame.poker;
assert.ok(pview.seats.every((s) => s.cards === null));
M.advanceMinigame(g);
assert.ok(g.players.find((x) => x.id === g.minigame.winnerId).cards.some((c) => c.type === 'double_vote'));
M.closeMinigame(g);

// War
M.startMinigame(g, { game: 'war', rewardRole: 'sheriff', rounds: 3 });
for (let r = 0; r < 3; r++) {
  M.advanceMinigame(g); // start round
  const mg = g.minigame;
  for (const pair of mg.pairs) {
    while (!pair.done) {
      const pa = g.players.find((p) => p.id === pair.a);
      const pb = g.players.find((p) => p.id === pair.b);
      M.warPlay(g, pa, mg.hands[pa.id][mg.hands[pa.id].length - 1]);
      M.warPlay(g, pb, mg.hands[pb.id][0]);
    }
  }
  assert.equal(mg.stage, 'round_result');
}
M.advanceMinigame(g); // → winner
assert.equal(g.minigame.stage, 'nomination');
const winner = g.players.find((p) => p.id === g.minigame.winnerId);
M.nominate(g, winner, cits[2].id);
assert.equal(g.sheriffId, cits[2].id);
M.closeMinigame(g);

// Market
M.startMinigame(g, { game: 'market', rewardRole: 'bodyguard' });
const mk = g.minigame;
for (const [id, fs] of Object.entries(mk.holdings)) assert.notEqual(fs[0], fs[1]);
const counts = {};
Object.values(mk.holdings).flat().forEach((f) => (counts[f] = (counts[f] || 0) + 1));
assert.ok(Math.max(...Object.values(counts)) - Math.min(...Object.values(counts)) <= 1);
const p0 = g.players[0];
M.marketToken(g, p0, { kind: 'secret', fruit: mk.fruits[0] });
assert.throws(() => M.marketToken(g, p0, { kind: 'change', from: mk.holdings[p0.id][0], to: 'x' }), /użyłeś już/);
for (let r = 0; r < 4; r++) {
  M.advanceMinigame(g); // pricing
  for (const p of g.players) {
    const prices = {};
    for (const f of mk.holdings[p.id]) prices[f] = p === p0 ? 4 : 5;
    M.marketSetPrices(g, p, prices);
  }
  M.advanceMinigame(g); // results
  M.advanceMinigame(g); // next round / winner
}
assert.equal(mk.stage, 'nomination');
assert.equal(mk.winnerId, p0.id);
const pv = playerView(g, g.players[1]);
assert.ok(pv.minigame.results[0].perFruit[mk.fruits[0]].hidden);
M.hostNominate(g, cits[3].id);
assert.equal(g.bodyguardId, cits[3].id);
M.closeMinigame(g);

// Race → card (any game can be played for any reward)
assert.equal(R.uniqueHighest({ dog: 2, horse: 2, turtle: 1 }), 'turtle');
assert.equal(R.uniqueHighest({ dog: 2, horse: 2 }), null);
assert.equal(R.uniqueHighest({ dog: 3, horse: 3, eagle: 3, hare: 3, turtle: 1 }), 'turtle');
M.startMinigame(g, { game: 'race', card: 'check' });
const rc = g.minigame;
assert.throws(() => M.raceAction(g, g.players[0], { move: 'bet', animals: ['dog', 'dog'] }), /dwa różne/);
M.raceAction(g, g.players[0], { move: 'bet', animals: ['turtle', 'hare'] });
M.advanceMinigame(g); // close betting (others get random bets)
const nPl = g.players.filter((p) => p.alive).length;
assert.equal(Object.values(rc.pool).reduce((a, b) => a + b, 0), nPl * 3);
assert.equal(rc.stage, 'turns');
const notMe = g.players.find((p) => p.alive && p.id !== rc.turn.playerId);
assert.throws(() => M.raceAction(g, notMe, { move: 'draw' }), /nie Twoja tura/);
let passer = null;
let guard = 0;
while (!rc.final && guard++ < 500) {
  if (rc.stage === 'round_result') {
    M.advanceMinigame(g);
    continue;
  }
  const tp = g.players.find((p) => p.id === rc.turn.playerId);
  if (rc.stage === 'turns' && passer && rc.turnIdx === 0 && !rc.passedId) {
    assert.equal(rc.order.at(-1), passer); // last round's passer moves last
    passer = null;
  }
  if (!rc.passedId && rc.turnIdx === 0) {
    passer = tp.id;
    M.raceAction(g, tp, { move: 'pass' });
    continue;
  }
  M.raceAction(g, tp, { move: 'draw' });
  if (rc.turn?.playerId === tp.id && rc.turn.step === 'placing') {
    assert.equal(playerView(g, cits[1]).minigame.turn.drawn, tp.id === cits[1].id ? rc.turn.drawn : null);
    M.raceAction(g, tp, { move: 'place', fields: rc.turn.drawn.map((a) => (a === 'turtle' ? 3 : 1)) });
  }
}
assert.equal(rc.stage, 'finished');
assert.ok(g.players.find((p) => p.id === rc.winnerId).cards.some((c) => c.type === 'check'));
assert.equal(playerView(g, g.players.find((p) => p.id !== rc.winnerId)).minigame.winnerId, null, 'card winner stays secret');
assert.ok(Object.values(rc.positions).some((v) => v > R.RACE_FIELDS));
assert.equal(rc.final.standings.length, 5);
assert.ok(rc.final.candidates.length >= 1);
M.closeMinigame(g);
for (const p of g.players) p.effects.immunity = false;

// Skill game for a role → public winner nominates
M.startMinigame(g, { game: 'memory', rewardRole: 'sheriff' });
M.skillSubmit(g, cits[3], 20);
M.skillSubmit(g, cits[2], 5);
M.advanceMinigame(g);
assert.equal(g.minigame.stage, 'nomination');
assert.equal(playerView(g, cits[0]).minigame.winnerId, cits[3].id);
M.nominate(g, cits[3], cits[2].id);
assert.equal(g.sheriffId, cits[2].id);
// Who got the role is secret: only the nominee and the chooser know; the feed names nobody
const outsider = g.players.find((p) => p.alive && p.id !== cits[3].id && p.id !== cits[2].id);
assert.equal(playerView(g, outsider).game.sheriffId, null);
assert.equal(playerView(g, outsider).minigame.nomineeId, null);
assert.deepEqual(playerView(g, outsider).minigame.reveal, { mine: false, chooser: false });
assert.deepEqual(playerView(g, cits[2]).minigame.reveal, { mine: true, chooser: false });
assert.equal(playerView(g, cits[2]).game.sheriffId, cits[2].id);
assert.equal(playerView(g, cits[3]).minigame.nomineeId, cits[2].id);
assert.ok(!g.feed.at(-1).text.includes(cits[2].nick));
M.closeMinigame(g);

// Random game from the pool; no repeat of the last one; rewards are validated
g.settings.auto.games = ['war', 'memory'];
M.startMinigame(g, { rewardRole: 'bodyguard' });
assert.equal(g.minigame.game, 'war', 'last game was memory → war drawn');
M.closeMinigame(g);
assert.throws(() => M.startMinigame(g, { rewardRole: 'medic' }), /Nieznana rola/);
assert.throws(() => M.startMinigame(g, {}), /Wybierz nagrodę/);
g.settings.auto.games = ['war', 'market', 'race', 'trust', 'poker', 'blackjack', 'memory', 'targets', 'pickpocket'];

// Kozi Pakt → veto card
M.startMinigame(g, { game: 'trust', card: 'veto', rounds: 2 });
const tr = g.minigame;
assert.equal(tr.type, 'trust');
assert.equal(tr.round, 1);
const alivePl = g.players.filter((p) => p.alive);
assert.equal(tr.pairs.length, Math.floor(alivePl.length / 2));
assert.throws(() => M.trustChoose(g, alivePl[0], { choice: 'coop' }), /nie podejmuje/);
M.advanceMinigame(g); // → deciding
const [pa, pb] = [tr.pairs[0].a, tr.pairs[0].b].map((id) => g.players.find((p) => p.id === id));
M.trustChoose(g, pa, { choice: 'betray' });
M.trustChoose(g, pb, { choice: 'coop' });
// partner's choice stays secret before resolution
assert.equal(playerView(g, pb).minigame.myChoice, 'coop');
assert.ok(!JSON.stringify(playerView(g, pb).minigame).includes('betray'));
M.advanceMinigame(g); // resolve (others undecided → coop)
assert.equal(tr.stage, 'results');
assert.equal(tr.scores[pa.id], 5);
assert.equal(tr.scores[pb.id], 0);
assert.equal(playerView(g, pb).minigame.history[0].mine.them, 'betray');
assert.equal(playerView(g, pb).minigame.history[0].betrayals, 1);
const third = g.players.find((p) => p.alive && p.id !== pa.id && p.id !== pb.id && p.id !== tr.byeId);
assert.equal(playerView(g, third).minigame.history[0].mine.them, 'coop');
M.advanceMinigame(g); // round 2 (stake x2)
assert.equal(tr.round, 2);
M.advanceMinigame(g); // deciding
const fp = g.players.find((p) => p.id === tr.pairs[0].a);
M.trustChoose(g, fp, { choice: 'betray', double: true });
M.advanceMinigame(g); // resolve
assert.equal(tr.tokens[fp.id], false);
M.advanceMinigame(g); // finish → card
assert.equal(tr.stage, 'finished');
const vetoOwner = g.players.find((p) => p.id === tr.winnerId);
assert.ok(vetoOwner.cards.some((c) => c.type === 'veto'));
assert.equal(playerView(g, g.players.find((p) => p.id !== vetoOwner.id)).minigame.winnerId, null);
M.closeMinigame(g);

// Veto annuls the city vote
E.useCard(g, vetoOwner, vetoOwner.cards.find((c) => c.type === 'veto').id);
E.startCityVote(g);
for (const p of g.players.filter((x) => x.alive)) E.castCityVote(g, p, p.id === cits[1].id ? cits[2].id : cits[1].id);
E.endCityVote(g);
assert.equal(g.lastVote.outcome, 'veto');
assert.equal(cits[1].alive, true);
assert.ok(g.players.every((p) => !p.effects.veto));

// Card use + city vote with immunity
const immCard = cits[0].cards.find((c) => c.type === 'immunity');
E.useCard(g, cits[0], immCard.id);
E.startCityVote(g);
assert.deepEqual(g.vote.immune, [cits[0].id]);
assert.throws(() => E.castCityVote(g, mafia[0], cits[0].id), /immunitet/);
for (const p of g.players) E.castCityVote(g, p, p.id === mafia[0].id ? cits[1].id : mafia[0].id);
E.endCityVote(g);
assert.equal(mafia[0].alive, false);
assert.equal(g.lastVote.outcome, 'eliminated');

// Night: bodyguard saves target
E.startNight(g);
E.mafiaVote(g, mafia[1], cits[4].id);
E.bodyguardProtect(g, cits[3], cits[4].id);
E.endNight(g);
assert.equal(cits[4].alive, true);
assert.equal(g.day, 2);

// Sheriff
const res = E.sheriffCheck(g, cits[2], mafia[1].id);
assert.equal(res.isMafia, true);
assert.throws(() => E.sheriffCheck(g, cits[2], cits[0].id), /jutro/);

// Night kill then vote out last mafia → citizens win
E.startNight(g);
E.mafiaVote(g, mafia[1], cits[0].id);
E.endNight(g);
assert.equal(cits[0].alive, false);
E.startCityVote(g);
for (const p of g.players.filter((x) => x.alive)) E.castCityVote(g, p, p.id === mafia[1].id ? 'skip' : mafia[1].id);
E.endCityVote(g);
assert.equal(g.status, 'ended');
assert.equal(g.winner, 'citizens');
assert.ok(adminView(g).players[0].token);
console.log('✅ Wszystkie testy silnika przeszły. Feed:');
console.log(g.feed.map((f) => '  ' + f.text).join('\n'));
