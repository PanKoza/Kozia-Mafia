// Autopilot self-test: node src/game/autopilottest.js
import assert from 'assert/strict';
import { autopilotTick, ensureAuto, GRACE_MS, minigameCandidates, nextStep, setReady, timerView, updateAutoSettings } from './autopilot.js';
import * as E from './engine.js';
import * as M from './minigames.js';
import { playerView } from './views.js';

const names = ['Host', 'Ala', 'Bartek', 'Celina', 'Darek', 'Ewa', 'Franek'];
let now = Date.now();
const later = (sec) => (now += sec * 1000);
const tick = () => autopilotTick(g, { now });

const g = E.createGame({ name: 'Auto', mafiaCount: 2 }, new Set());
const host = E.addPlayer(g, names[0], { isHost: true });
for (const n of names.slice(1)) E.addPlayer(g, n);
assert.equal(g.settings.auto.enabled, true);
assert.equal(nextStep(g), null); // lobby → nothing scheduled
E.startGame(g);
assert.ok(['mafia', 'citizen'].includes(host.role), 'host gets a role like everyone else');

// Host view: host block, but no secrets of others.
const hv = playerView(g, host);
assert.equal(hv.me.isHost, true);
assert.ok(hv.host.password === undefined || typeof hv.host.password === 'string');
if (host.role === 'citizen') assert.ok(hv.players.every((p) => p.role === null));
assert.equal(playerView(g, g.players[1]).host, null);

const s = ensureAuto(g);
updateAutoSettings(g, { rewards: ['sheriff', 'bodyguard'], games: ['war', 'market'] }); // roles only, no cards
const runOut = () => {
  for (let i = 0; i < 300 && g.minigame; i++) {
    later(Math.max(1, Math.ceil((g.timer.deadline - now) / 1000)));
    tick();
  }
};
const special = () => [g.sheriffId, g.bodyguardId];

/* Day 1 opening: one role game (Bodyguard; nobody plays → self-nomination), then the first night */
assert.ok(tick());
assert.equal(g.timer.label, 'Mini-gra o rolę');
assert.equal(timerView(g).deadline, now + s.morning * 1000);
later(s.morning - 1);
assert.equal(tick(), false);
later(1);
assert.ok(tick());
assert.ok(['war', 'market'].includes(g.minigame?.type));
assert.equal(g.minigame.rewardRole, 'bodyguard');
runOut();
assert.equal(g.minigame, null);
assert.ok(g.bodyguardId && !g.sheriffId, 'only one role on day 1');
assert.equal(g.day, 1);

/* …then straight to the first night – no city vote on day 1 */
assert.equal(g.timer.label, 'Pierwsza noc');
later(s.morning);
tick();
assert.equal(g.phase, 'night');
assert.equal(g.lastVote, null);
const mafia = g.players.filter((p) => p.role === 'mafia');
const target = g.players.find((p) => p.alive && p.role === 'citizen' && !special().includes(p.id));
E.mafiaVote(g, mafia[0], target.id);
tick();
assert.equal(g.timer.early, false, 'one mafioso still undecided');
E.mafiaVote(g, mafia[1], target.id);
tick();
assert.equal(g.timer.early, false, 'bodyguard has not chosen yet');
E.bodyguardProtect(g, g.players.find((p) => p.id === g.bodyguardId), g.bodyguardId);
tick();
assert.equal(g.timer.early, true);
later(GRACE_MS / 1000);
tick();
assert.equal(g.day, 2);
assert.equal(g.phase, 'day');
assert.equal(target.alive, false);

/* Day 2: the next role game (Sheriff) first, then the city vote */
assert.equal(g.timer.label, 'Mini-gra o rolę');
later(s.morning);
tick();
assert.equal(g.minigame.rewardRole, 'sheriff');
runOut();
assert.ok(g.sheriffId, 'sheriff handed out on day 2');
assert.equal(g.day, 2);

/* …roles taken, no card games → discussion; everyone presses "Gotowy" → city vote right away */
assert.equal(minigameCandidates(g).length, 0);
assert.equal(g.timer.label, 'Obrady miasta');
const living = g.players.filter((p) => p.alive);
for (const p of living.slice(0, -1)) setReady(g, p);
setReady(g, living[0], false); // un-ready
setReady(g, living[0]);
assert.equal(tick(), false, 'one player still not ready');
assert.deepEqual(timerView(g, living.at(-1)).ready, { count: living.length - 1, total: living.length, me: false, canVote: true });
setReady(g, living.at(-1));
tick();
assert.equal(g.phase, 'city_vote');
const victim = g.players.find((p) => p.alive && p.role === 'citizen' && !special().includes(p.id));
for (const p of living) E.castCityVote(g, p, p.id === victim.id ? 'skip' : victim.id);
tick();
assert.equal(g.timer.early, true);
assert.equal(g.timer.deadline, now + GRACE_MS);
later(GRACE_MS / 1000);
tick();
assert.equal(g.phase, 'day');
assert.equal(victim.alive, false);
assert.equal(g.timer.label, 'Zapada noc');

/* Dusk → night 2 (nobody acts, time runs out) → day 3 starts with the discussion */
later(s.voteResult);
tick();
assert.equal(g.phase, 'night');
later(s.night);
tick();
assert.equal(g.day, 3);
assert.equal(g.status, 'running');
assert.equal(g.timer.label, 'Obrady miasta');

/* Host "Dalej" skips the countdown; works with the autopilot off too */
updateAutoSettings(g, { enabled: false });
assert.equal(g.timer, null);
tick();
assert.equal(g.timer, null);
autopilotTick(g, { now, force: true });
assert.equal(g.phase, 'city_vote');
assert.equal(g.timer, null);
E.endCityVote(g);
assert.throws(() => updateAutoSettings(g, { games: [] }), /przynajmniej jedną/);
updateAutoSettings(g, { enabled: true, rewards: ['sheriff', 'bodyguard', 'check', 'shield', 'immunity', 'double_vote', 'steal', 'veto'], intro: 0 });

/* Skill game: all alive submit → early end, card awarded, closed */
const day = g.day;
g.lastVote = null; // pretend no vote yet today
M.startMinigame(g, { game: 'memory', card: 'check' });
tick();
for (const p of g.players.filter((x) => x.alive)) M.skillSubmit(g, p, p.nick.length);
tick();
assert.equal(g.timer.early, true);
later(GRACE_MS / 1000);
tick();
assert.equal(g.minigame.stage, 'finished');
assert.ok(g.awardedCards.includes('check'));
later(s.result);
tick();
assert.equal(g.minigame, null);
assert.equal(g.day, day);

/* Intro: animated rules first; everyone "ready" (= "Rozumiem – gram!") ends it early */
updateAutoSettings(g, { intro: 30 });
M.startMinigame(g, { game: 'targets', card: 'shield' });
tick();
assert.equal(g.timer.label, 'Zasady mini-gry');
assert.equal(playerView(g, g.players.find((p) => p.alive)).minigame.intro, true);
for (const p of g.players.filter((x) => x.alive)) setReady(g, p);
tick();
assert.equal(g.minigame.introDone, true);
assert.equal(g.timer.label, 'Koniec gry', 'the game countdown starts after the intro');
M.closeMinigame(g);
updateAutoSettings(g, { intro: 0 }); // the remaining checks run without intros

/* Ready is not offered while one specific person has to move */
M.startMinigame(g, { game: 'poker', card: 'double_vote' });
tick();
assert.equal(timerView(g, g.players.find((p) => p.alive)).ready, undefined);
assert.throws(() => setReady(g, g.players.find((p) => p.alive)), /konkretnej osoby/);
M.closeMinigame(g);
g.awardedCards = g.awardedCards.filter((c) => c !== 'double_vote');

/* Poker: turns are forced, hands dealt automatically, table closes at the overall deadline */
M.startMinigame(g, { game: 'poker', card: 'double_vote' });
tick();
const tv = timerView(g);
assert.equal(tv.label, 'Zamknięcie stołu');
assert.ok(tv.sub.label.startsWith('Ruch: '));
const end = g.minigame.endsAt;
let hands = g.minigame.poker.handNo;
for (let i = 0; i < 400 && g.minigame?.stage === 'playing'; i++) {
  later(Math.max(1, Math.ceil((g.timer.deadline - now) / 1000)));
  tick();
}
assert.equal(g.minigame.stage, 'finished');
assert.ok(now >= end || g.minigame.poker.seats.filter((id) => g.minigame.poker.chips[id] > 0).length < 2);
assert.ok(g.minigame.poker.handNo > hands, 'next hands were dealt automatically');
assert.ok(g.awardedCards.includes('double_vote'));
later(s.result);
tick();
assert.equal(g.minigame, null);

/* Race: betting closes, turns are skipped on timeout, race ends with a nomination */
g.sheriffId = null;
M.startMinigame(g, { game: 'race', rewardRole: 'sheriff' });
for (let i = 0; i < 2000 && g.minigame; i++) {
  later(Math.max(1, Math.ceil((g.timer.deadline - now) / 1000)));
  tick();
}
assert.equal(g.minigame, null);
assert.ok(g.sheriffId, 'sheriff nominated automatically');

/* Autopilot draws the game from the pool for each reward */
updateAutoSettings(g, { games: ['trust'], rewards: ['veto'] });
assert.deepEqual(minigameCandidates(g), [{ card: 'veto' }]);
M.startMinigame(g, minigameCandidates(g)[0]);
assert.equal(g.minigame.type, 'trust');
M.closeMinigame(g);

/* Old saves: `games` listed rewards → migrated to rewards + full pool */
const legacy = E.createGame({ name: 'Legacy' }, new Set());
legacy.settings.auto.games = ['war', 'race', 'check'];
delete legacy.settings.auto.rewards;
ensureAuto(legacy);
assert.deepEqual(legacy.settings.auto.rewards, ['sheriff', 'check']);
assert.equal(legacy.settings.auto.games.length, 9);

/* Settings are clamped */
updateAutoSettings(g, { vote: 1, perDay: 99, night: 'abc' === 'x' ? 0 : 99999 });
assert.equal(g.settings.auto.vote, 15);
assert.equal(g.settings.auto.perDay, 3);
assert.equal(g.settings.auto.night, 1800);

/* Old saves (no settings.auto) stay manual */
const old = E.createGame({ name: 'Old' }, new Set());
delete old.settings.auto;
ensureAuto(old);
assert.equal(old.settings.auto.enabled, false);

console.log('✅ autopilot OK');

/* Rematch: after the end, back to the lobby with the same players, everything wiped */
E.endGame(g, null);
const tokens = g.players.map((p) => p.token);
E.newGame(g);
assert.equal(g.status, 'lobby');
assert.equal(g.gameNo, 2);
assert.deepEqual(g.players.map((p) => p.token), tokens);
assert.ok(g.players.every((p) => p.alive && !p.role && !p.cards.length && !p.inbox.length));
assert.equal(g.players.find((p) => p.isHost).nick, 'Host');
assert.ok(!g.sheriffId && !g.awardedCards.length && !g.minigameHistory.length);
assert.throws(() => E.newGame(g), /po zakończeniu/);
E.startGame(g);
assert.equal(g.players.filter((p) => p.role === 'mafia').length, 2);
console.log('✅ nowa gra OK');
