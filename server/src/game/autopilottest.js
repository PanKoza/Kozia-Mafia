// Autopilot self-test: node src/game/autopilottest.js
import assert from 'assert/strict';
import { autopilotTick, ensureAuto, GRACE_MS, minigameCandidates, nextStep, timerView, updateAutoSettings } from './autopilot.js';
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
updateAutoSettings(g, { games: ['war'] }); // deterministic: day 1 = War for the sheriff

/* Day 1 morning → minigame */
assert.ok(tick());
assert.equal(g.timer.label, 'Mini-gra');
assert.equal(timerView(g).deadline, now + s.morning * 1000);
later(s.morning - 1);
assert.equal(tick(), false);
later(1);
assert.ok(tick());
assert.equal(g.minigame?.type, 'war');
assert.equal(g.minigame.rewardRole, 'sheriff');
assert.equal(g.timer.label, 'Pierwsza runda'); // next countdown already scheduled

/* War runs by itself: negotiation → rounds (nobody plays) → nomination → self-nomination → close */
for (let i = 0; i < 40 && g.minigame; i++) {
  later(Math.ceil((g.timer.deadline - now) / 1000));
  tick();
}
assert.equal(g.minigame, null, 'war finished and closed');
assert.ok(g.sheriffId, 'sheriff nominated automatically');
assert.equal(g.minigameHistory.at(-1).day, 1);

/* Discussion → city vote; everyone votes → countdown shortened */
assert.equal(g.timer.label, 'Obrady miasta');
later(s.discussion);
tick();
assert.equal(g.phase, 'city_vote');
const mafia = g.players.filter((p) => p.role === 'mafia');
const cits = g.players.filter((p) => p.role === 'citizen');
const victim = cits.find((p) => p.id !== g.sheriffId) ?? cits[0];
for (const p of g.players) E.castCityVote(g, p, p.id === victim.id ? 'skip' : victim.id);
tick();
assert.equal(g.timer.early, true);
assert.equal(g.timer.deadline, now + GRACE_MS);
later(GRACE_MS / 1000);
tick();
assert.equal(g.phase, 'day');
assert.equal(victim.alive, false);
assert.equal(g.timer.label, 'Zapada noc');

/* Dusk → night; mafia agrees + guard (none) → short countdown → day 2 */
later(s.voteResult);
tick();
assert.equal(g.phase, 'night');
const target = g.players.find((p) => p.alive && p.role === 'citizen' && p.id !== g.sheriffId);
E.mafiaVote(g, mafia[0], target.id);
tick();
assert.equal(g.timer.early, false, 'one mafioso still undecided');
E.mafiaVote(g, mafia[1], target.id);
tick();
assert.equal(g.timer.early, true);
later(GRACE_MS / 1000);
tick();
assert.equal(g.day, 2);
assert.equal(g.phase, 'day');
assert.equal(target.alive, false);

/* Nothing left in the rotation (sheriff taken, only War enabled) → straight to discussion */
assert.equal(minigameCandidates(g).length, 0);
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
updateAutoSettings(g, { enabled: true, games: ['war', 'market', 'race', 'check', 'shield', 'immunity', 'double_vote', 'steal', 'veto'] });

/* Skill game: all alive submit → early end, card awarded, closed */
const day = g.day;
g.lastVote = null; // pretend no vote yet today
M.startMinigame(g, { kind: 'skill', card: 'check' });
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

/* Poker: turns are forced, hands dealt automatically, table closes at the overall deadline */
M.startMinigame(g, { kind: 'skill', card: 'double_vote' });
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
g.medicId = null;
M.startMinigame(g, { kind: 'race' });
for (let i = 0; i < 2000 && g.minigame; i++) {
  later(Math.max(1, Math.ceil((g.timer.deadline - now) / 1000)));
  tick();
}
assert.equal(g.minigame, null);
assert.ok(g.medicId, 'medic nominated automatically');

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
