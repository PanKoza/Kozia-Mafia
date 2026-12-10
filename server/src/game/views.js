import { timerView } from './autopilot.js';
import { sellersOf } from './minigames.js';
import { seatView } from './blackjack.js';
import { pokerView } from './poker.js';

const stripPrivate = (obj) => {
  const out = {};
  for (const [k, v] of Object.entries(obj)) if (!k.startsWith('_')) out[k] = v;
  return out;
};

/* ------------------------------------------------------------------ */
/* Player view – only what this player is allowed to know              */
/* ------------------------------------------------------------------ */

export function playerView(g, p) {
  const isMafia = p.role === 'mafia';
  const ended = g.status === 'ended';

  const players = g.players.map((x) => ({
    id: x.id,
    nick: x.nick,
    alive: x.alive,
    isHost: !!x.isHost,
    role: ended ? x.role : x.revealedRole || (isMafia && x.role === 'mafia' ? 'mafia' : null),
  }));

  let vote = null;
  if (g.phase === 'city_vote' && g.vote) {
    vote = {
      myVote: g.vote.votes[p.id] ?? null,
      immune: g.vote.immune,
      votedCount: Object.keys(g.vote.votes).length,
      totalVoters: g.players.filter((x) => x.alive).length,
    };
  }

  let night = null;
  if (g.phase === 'night' && g.night) {
    night = {};
    if (isMafia) night.mafiaVotes = g.night.votes;
    if (g.bodyguardId === p.id) night.protectId = g.night.protectId;
  }

  return {
    serverTime: Date.now(),
    me: {
      id: p.id,
      nick: p.nick,
      role: p.role,
      alive: p.alive,
      cards: p.cards,
      effects: p.effects,
      isBodyguard: g.bodyguardId === p.id,
      isSheriff: g.sheriffId === p.id,
      isHost: !!p.isHost,
      sheriffUsedToday: p.sheriffLastDay === g.day,
      inbox: p.inbox.slice(-50),
    },
    game: {
      code: g.code,
      name: g.name,
      status: g.status,
      phase: g.phase,
      day: g.day,
      winner: g.winner,
      settings: g.settings,
      // Special roles are secret: everyone sees only their own (all of them after the game).
      bodyguardId: ended || g.bodyguardId === p.id ? g.bodyguardId : null,
      sheriffId: ended || g.sheriffId === p.id ? g.sheriffId : null,
      awardedCards: g.awardedCards,
      feed: g.feed.slice(-80),
      lastVote: g.lastVote,
      gameNo: g.gameNo || 1,
      timer: timerView(g, p),
      autopilot: !!g.settings.auto?.enabled,
    },
    // Host-player gets the lobby essentials and the autopilot settings – never anything secret.
    host: p.isHost ? { password: g.password, settings: g.settings } : null,
    players,
    vote,
    night,
    mafiaChat: isMafia ? g.mafiaChat.slice(-100) : null,
    minigame: minigamePlayerView(g, p),
  };
}

function minigamePlayerView(g, p) {
  const mg = g.minigame;
  if (!mg) return null;
  const common = {
    id: mg.id,
    type: mg.type,
    game: mg.game,
    card: mg.card ?? null,
    stage: mg.stage,
    round: mg.round,
    totalRounds: mg.totalRounds,
    rewardRole: mg.rewardRole,
    participating: mg.participants.includes(p.id),
    participantCount: mg.participants.length,
    // A card is handed out in secret; a role winner nominates publicly.
    winnerId: mg.card ? (mg.winnerId === p.id ? p.id : null) : mg.winnerId,
    iWon: !!mg.winnerId && mg.winnerId === p.id,
    // Only the nominee and the one who chose know who got the role.
    nomineeId: mg.nomineeId && (p.id === mg.nomineeId || p.id === mg.winnerId) ? mg.nomineeId : null,
    // Animated "who gets it" reveal – the result is shown only to the recipient.
    reveal: mg.awarded
      ? {
          mine: mg.rewardRole ? mg.nomineeId === p.id : mg.winnerId === p.id,
          chooser: !!mg.rewardRole && mg.winnerId === p.id,
        }
      : null,
    tiebreak: mg.tiebreak ?? null,
    intro: mg.introDone === false, // animated rules are being shown
  };

  if (mg.type === 'war') {
    const myPair = mg.pairs.find((x) => x.a === p.id || x.b === p.id);
    let duel = null;
    if (myPair) {
      const side = myPair.a === p.id ? 'A' : 'B';
      const other = side === 'A' ? 'B' : 'A';
      duel = {
        opponentId: side === 'A' ? myPair.b : myPair.a,
        myPick: myPair[`pick${side}`],
        opponentPicked: myPair[`pick${other}`] !== null,
        stake: myPair.stake,
        log: myPair.log.map((l) => ({ me: side === 'A' ? l.a : l.b, them: side === 'A' ? l.b : l.a })),
        done: myPair.done,
        winner: myPair.winner,
      };
    }
    return {
      ...common,
      hand: mg.hands[p.id] ?? [],
      scores: mg.scores,
      duel,
      bye: mg.byeId === p.id,
      // Finished duels are public (cards played + winner).
      pairs: mg.pairs.map((x) => ({ a: x.a, b: x.b, done: x.done, winner: x.winner, log: x.done ? x.log : [] })),
    };
  }

  if (mg.type === 'market') {
    const groupSizes = Object.fromEntries(mg.fruits.map((f) => [f, sellersOf(mg, f).length]));
    const results = mg.results.map((r) => ({
      round: r.round,
      perFruit: Object.fromEntries(
        Object.entries(r.perFruit).map(([f, v]) =>
          v.hidden ? [f, { sellers: v.sellers, hidden: true }] : [f, v]
        )
      ),
      mine: r.personal[p.id] ?? null,
    }));
    return {
      ...common,
      fruits: mg.fruits,
      groupSizes,
      myFruits: mg.holdings[p.id] ?? [],
      myTokens: mg.tokens[p.id] ?? null,
      tokenUsedThisRound: mg.tokenRound[p.id] === mg.round,
      myPrices: mg.prices[p.id] ?? null,
      pricedCount: Object.keys(mg.prices).length,
      myMoney: mg.money[p.id] ?? 0,
      results,
      announcements: mg.announcements,
      ranking:
        mg.stage === 'nomination' || mg.stage === 'finished'
          ? Object.entries(mg.money).map(([id, money]) => ({ id, money })).sort((a, b) => b.money - a.money)
          : null,
    };
  }

  if (mg.type === 'skill') {
    const myScore = mg.scores[p.id];
    let myPlace = null;
    if ((mg.stage === 'finished' || mg.stage === 'nomination') && myScore !== undefined) {
      myPlace = 1 + Object.values(mg.scores).filter((s) => s > myScore).length;
    }
    return {
      ...common,
      myScore: myScore ?? null,
      submittedCount: Object.keys(mg.scores).length,
      myPlace,
      bj: mg.game === 'blackjack' ? seatView(mg.bj?.[p.id]) : undefined,
      poker: mg.game === 'poker' ? pokerView(mg.poker, p.id) : undefined,
    };
  }
  if (mg.type === 'trust') {
    const myPair = mg.pairs.find((x) => x.a === p.id || x.b === p.id);
    const side = myPair?.a === p.id ? 'a' : 'b';
    const other = side === 'a' ? 'b' : 'a';
    const mine = (h) => {
      const pr = h.pairs.find((x) => x.a === p.id || x.b === p.id);
      if (!pr) return { round: h.round, bye: h.byeId === p.id };
      const s = pr.a === p.id ? 'a' : 'b';
      const o = s === 'a' ? 'b' : 'a';
      return { round: h.round, partnerId: pr[o], me: pr.result[s], them: pr.result[o], points: pr.result[`p${s}`] };
    };
    const myScore = mg.scores[p.id];
    return {
      ...common,
      stake: mg.round === mg.totalRounds ? 2 : 1,
      partnerId: myPair ? myPair[other] : null,
      bye: mg.byeId === p.id,
      myChoice: mg.choices[p.id] ?? null,
      myDouble: !!mg.doubled[p.id],
      tokenLeft: !!mg.tokens[p.id],
      decidedCount: Object.keys(mg.choices).length,
      deciderCount: mg.pairs.length * 2,
      myScore: myScore ?? null,
      myPlace: (mg.stage === 'finished' || mg.stage === 'nomination') && myScore !== undefined ? 1 + Object.values(mg.scores).filter((s) => s > myScore).length : null,
      // Public: only how many betrayals happened. Private: your own pair.
      history: mg.history.map((h) => ({ round: h.round, stake: h.stake, betrayals: h.betrayals, mutualTrust: h.mutualTrust, mine: mine(h) })),
    };
  }

  if (mg.type === 'race') {
    const turn = mg.turn;
    const myTurn = turn?.playerId === p.id;
    const over = !!mg.final;
    return {
      ...common,
      myBet: mg.bets[p.id] ?? null,
      betCount: Object.keys(mg.bets).length,
      bets: over ? mg.bets : null,
      pool: mg.pool,
      roundPool: mg.roundPool,
      positions: mg.positions,
      ranking: mg.ranking,
      order: mg.order,
      turn: turn
        ? {
            playerId: turn.playerId,
            step: turn.step,
            drawn: myTurn ? turn.drawn : null,
          }
        : null,
      board: mg.board,
      passedId: mg.passedId,
      log: mg.log,
      final: mg.final,
    };
  }
  return common;
}

/* ------------------------------------------------------------------ */
/* Admin view – everything                                             */
/* ------------------------------------------------------------------ */

export function adminView(g) {
  const rest = stripPrivate(g);
  return {
    serverTime: Date.now(),
    ...rest,
    timer: timerView(g),
    players: g.players.map(({ pushSubs, ...pl }) => ({ ...pl, hasPush: pushSubs.length > 0 })),
  };
}

export function gameSummary(g) {
  return {
    code: g.code,
    name: g.name,
    status: g.status,
    phase: g.phase,
    day: g.day,
    players: g.players.length,
    createdAt: g.createdAt,
    winner: g.winner,
  };
}
