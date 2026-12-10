export const ROLES = {
  citizen: 'Obywatel',
  mafia: 'Mafioza',
};

export const SPECIAL_ROLES = {
  bodyguard: { field: 'bodyguardId', name: 'Ochroniarz' },
  sheriff: { field: 'sheriffId', name: 'Szeryf' },
};

/** Individual advantage cards — each can be won only once per game. */
export const CARDS = {
  double_vote: { name: 'Karta Podwójnego Głosu' },
  check: { name: 'Karta Sprawdzenia' },
  immunity: { name: 'Karta Immunitetu' },
  shield: { name: 'Karta Ochrony przed Mafią' },
  steal: { name: 'Karta Kradzieży' },
  veto: { name: 'Karta Weto' },
};

/**
 * Pula mini-gier. Każda nagroda (rola albo karta) jest rozgrywana w losowej grze z puli.
 * type = mg.type na serwerze (gry zręcznościowe/kasyno mają type 'skill' i game = klucz).
 */
export const GAMES = {
  war: { name: 'Wojna', emoji: '⚔️', type: 'war' },
  market: { name: 'Targ', emoji: '🍎', type: 'market' },
  race: { name: 'Wyścig', emoji: '🏇', type: 'race' },
  trust: { name: 'Kozi Pakt', emoji: '🤝', type: 'trust' },
  poker: { name: 'Kozi Poker', emoji: '♠️', type: 'skill' },
  blackjack: { name: 'Kozi Blackjack', emoji: '🃏', type: 'skill' },
  memory: { name: 'Pamięć Capo', emoji: '🧠', type: 'skill' },
  targets: { name: 'Strzelnica Don Kozła', emoji: '🎯', type: 'skill' },
  pickpocket: { name: 'Kieszonkowiec', emoji: '👛', type: 'skill' },
};

/** Everything a minigame can be played for: special roles first, then cards. */
export const REWARDS = [...Object.keys(SPECIAL_ROLES), ...Object.keys(CARDS)];

/** Sanity limits for skill-game scores (anti-nonsense, not anti-cheat). */
export const SCORE_LIMITS = {
  memory: [0, 60],
  targets: [0, 200],
  pickpocket: [0, 500],
};

export const FRUITS = [
  { key: 'apple', name: 'Jabłka', emoji: '🍎' },
  { key: 'banana', name: 'Banany', emoji: '🍌' },
  { key: 'grape', name: 'Winogrona', emoji: '🍇' },
  { key: 'orange', name: 'Pomarańcze', emoji: '🍊' },
  { key: 'cherry', name: 'Wiśnie', emoji: '🍒' },
  { key: 'pear', name: 'Gruszki', emoji: '🍐' },
];

export const MARKET_ROUNDS = 4;
export const CARD_VALUES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]; // 11=J 12=Q 13=K 14=A

/** Autopilot (automatyczny postęp gry) – domyślne czasy w sekundach. */
export const AUTO_DEFAULTS = {
  enabled: true,
  perDay: 1, // mini-gier dziennie
  morning: 60, // poranek – przerwa przed mini-grą
  discussion: 180, // dyskusja przed obradami
  vote: 120, // obrady miasta
  voteResult: 20, // wyniki obrad, potem zapada noc
  night: 90,
  negotiation: 90, // negocjacje w mini-grach
  decision: 60, // tajne decyzje / runda Wojny / zakłady
  result: 12, // pokazanie wyników rundy
  turn: 30, // tura w Wyścigu / ruch w Pokerze
  skill: 150, // gry zręcznościowe (jedna próba)
  casino: 480, // Poker i Blackjack
  nomination: 60, // zwycięzca wybiera, kogo nominuje
  intro: 30, // animowane zasady przed każdą mini-grą (0 = bez przerwy)
  rewards: [...REWARDS], // o co autopilot może rozgrywać mini-gry
  games: Object.keys(GAMES), // pula mini-gier, z której losowana jest gra
};

