export const CARD_INFO = {
  double_vote: {
    name: 'Podwójny Głos',
    full: 'Karta Podwójnego Głosu',
    icon: 'double',
    desc: 'Użyj w dzień, przed obradami miasta. W najbliższym głosowaniu Twój głos liczy się podwójnie.',
  },
  check: {
    name: 'Sprawdzenie',
    full: 'Karta Sprawdzenia',
    icon: 'lens',
    desc: 'Sprawdź jednego gracza – dowiesz się, czy jest Obywatelem, czy Mafiozą.',
  },
  immunity: {
    name: 'Immunitet',
    full: 'Karta Immunitetu',
    icon: 'shield',
    desc: 'Użyj w dzień, przed obradami. W najbliższym głosowaniu miasta nikt nie może na Ciebie głosować.',
  },
  shield: {
    name: 'Ochrona przed Mafią',
    full: 'Karta Ochrony przed Mafią',
    icon: 'vest',
    desc: 'Użyj w dzień. Najbliższej nocy mafia nie może Cię wyeliminować.',
  },
  steal: {
    name: 'Kradzież',
    full: 'Karta Kradzieży',
    icon: 'wallet',
    desc: 'Wskaż gracza – zabierasz mu losową nieużytą kartę. Jeśli nie ma żadnej, kradzież przepada. Okradziony nie wie, kto to zrobił.',
  },
  veto: {
    name: 'Weto',
    full: 'Karta Weto',
    icon: 'veto',
    desc: 'Użyj w dzień – przed obradami albo w ich trakcie. Najbliższe głosowanie miasta zostaje unieważnione i nikt nie odpada. Nikt nie wie, kto użył karty.',
  },
};

export const SPECIAL = {
  bodyguard: { name: 'Ochroniarz', icon: 'hand', desc: 'Każdej nocy może ochronić jedną osobę (także siebie) przed mafią.' },
  sheriff: { name: 'Szeryf', icon: 'badge', desc: 'Raz dziennie może sprawdzić, czy wybrany gracz jest mafią.' },
};

/** Pula mini-gier – każda nagroda (rola albo karta) jest rozgrywana w losowej grze z puli. */
export const GAME_INFO = {
  war: { name: 'Wojna', icon: 'swords', desc: 'Losowe pary, talia 2–A, wyższa karta wygrywa punkt. Remis = wojna i wyższa stawka.' },
  market: { name: 'Targ', icon: 'basket', desc: 'Sprzedajesz owoce i w tajemnicy ustalasz ceny. Najtańszy zgarnia popyt. 4 rundy.' },
  race: { name: 'Wyścig', icon: 'flag', desc: 'Obstaw dwa z pięciu zwierząt i rozkładaj żetony ruchu. Punkty za podium.' },
  trust: { name: 'Kozi Pakt', icon: 'hand', desc: 'Losowe pary co rundę. Dogadujcie się, a potem w tajemnicy: współpraca czy zdrada? Wynik pary znacie tylko Wy.' },
  poker: {
    name: 'Kozi Poker',
    icon: 'spade',
    desc: "Texas Hold'em przy jednym stole dla wszystkich. Każdy zaczyna z 1000 żetonów, ciemne rosną co 10 rozdań. Kto ma najwięcej żetonów, gdy host zamknie stół, wygrywa.",
  },
  blackjack: {
    name: 'Kozi Blackjack',
    icon: 'chip',
    desc: 'Każdy dostaje 100 żetonów i gra przeciw krupierowi. Obstawiaj, ile chcesz – albo nie graj wcale. Kto ma najwięcej żetonów, gdy host zamknie kasyno, wygrywa.',
  },
  memory: { name: 'Pamięć Capo', icon: 'brain', desc: 'Zapamiętaj i powtórz coraz dłuższą sekwencję. Najdłuższa poprawna sekwencja wygrywa.' },
  targets: { name: 'Strzelnica Don Kozła', icon: 'target', desc: 'Strzelaj do mafiosów w kapeluszach, oszczędzaj obywateli. 20 sekund.' },
  pickpocket: {
    name: 'Kieszonkowiec',
    icon: 'wallet',
    desc: '5 rund refleksu. Gdy strażnik się odwróci – łap portfel jak najszybciej. Złapiesz za wcześnie, zostajesz przyłapany i tracisz rundę.',
  },
};

/** Stawka mini-gry: rola (nominacja) albo karta. */
export const rewardInfo = (mg) =>
  mg?.rewardRole && SPECIAL[mg.rewardRole]
    ? { kind: 'role', icon: SPECIAL[mg.rewardRole].icon, name: SPECIAL[mg.rewardRole].name, text: `Nominacja: ${SPECIAL[mg.rewardRole].name}` }
    : mg?.card && CARD_INFO[mg.card]
      ? { kind: 'card', icon: CARD_INFO[mg.card].icon, name: CARD_INFO[mg.card].full, text: CARD_INFO[mg.card].full }
      : null;

/** Nazwa gry z puli (stare zapisy: bez `game` → typ). */
export const gameInfo = (mg) => GAME_INFO[mg?.game] ?? GAME_INFO[mg?.type] ?? { name: 'Mini-gra', icon: 'dice', desc: '' };

export const ANIMAL_INFO = {
  dog: { name: 'Pies', emoji: '🐕' },
  horse: { name: 'Koń', emoji: '🐎' },
  turtle: { name: 'Żółw', emoji: '🐢' },
  hare: { name: 'Zając', emoji: '🐇' },
  eagle: { name: 'Orzeł', emoji: '🦅' },
};
export const ANIMALS = Object.keys(ANIMAL_INFO);
export const RACE_FIELDS = 7; // musi być równe RACE_FIELDS w server/src/game/race.js

export const FRUIT_INFO = {
  apple: { name: 'Jabłka', emoji: '🍎' },
  banana: { name: 'Banany', emoji: '🍌' },
  grape: { name: 'Winogrona', emoji: '🍇' },
  orange: { name: 'Pomarańcze', emoji: '🍊' },
  cherry: { name: 'Wiśnie', emoji: '🍒' },
  pear: { name: 'Gruszki', emoji: '🍐' },
};

export const cardLabel = (v) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[v] || String(v);

export const PHASE_LABEL = {
  lobby: 'Poczekalnia',
  day: 'Dzień',
  city_vote: 'Obrady miasta',
  night: 'Noc',
  ended: 'Koniec gry',
};
