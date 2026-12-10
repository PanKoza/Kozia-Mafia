import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { Badge, Button, GameHeader, Label, Panel, Title, useAction } from '../../components/ui.jsx';
import { HAPTIC, vibrate } from '../../lib/haptics.js';
import { ANIMAL_INFO, ANIMALS, RACE_FIELDS, rewardInfo } from '../../lib/labels.js';
import { useReveal } from '../../lib/motion.js';

const E = (a) => ANIMAL_INFO[a].emoji;

export default function RaceGame({ state, act }) {
  const { me, players, minigame: mg } = state;
  const nick = (id) => players.find((p) => p.id === id)?.nick ?? '?';
  const scope = useReveal([mg.stage, mg.round]);
  const [run, busy] = useAction(async (move, payload = {}) => {
    await act('race', { move, ...payload });
    vibrate(HAPTIC.ok);
  });

  const myTurn = mg.turn?.playerId === me.id;
  const prevTurn = useRef(myTurn);
  useEffect(() => {
    if (myTurn && !prevTurn.current) vibrate(HAPTIC.alert);
    prevTurn.current = myTurn;
  }, [myTurn]);

  return (
    <div ref={scope} className="space-y-4">
      <GameHeader icon="flag" kicker={mg.round ? `Mini-gra · runda ${mg.round}` : 'Mini-gra · zakłady'} title="Wyścig">
        <Badge tone="red">
          <Icon name={rewardInfo(mg)?.icon} size={11} /> Nagroda: {rewardInfo(mg)?.name}
        </Badge>
      </GameHeader>

      {mg.stage !== 'betting' && mg.myBet && <MyBet mg={mg} />}
      {mg.stage === 'betting' ? <Betting mg={mg} run={run} busy={busy} /> : <Track positions={mg.positions} myBet={mg.myBet} />}

      {mg.stage === 'turns' && (myTurn ? <MyTurn mg={mg} run={run} busy={busy} /> : <WaitingTurn mg={mg} nick={nick} />)}
      {mg.stage === 'turns' && <Board board={mg.board} roundPool={mg.roundPool} />}
      {mg.stage === 'round_result' && mg.log.length > 0 && <RoundResult entry={mg.log.at(-1)} />}

      {mg.stage !== 'betting' && <Order mg={mg} nick={nick} me={me} />}
    </div>
  );
}

/* ------------------------------ betting ----------------------------- */

function Betting({ mg, run, busy }) {
  const [pick, setPick] = useState(mg.myBet ?? []);
  const toggle = (a) => setPick((p) => (p.includes(a) ? p.filter((x) => x !== a) : p.length < 2 ? [...p, a] : [p[1], a]));
  const saved = mg.myBet && pick.length === 2 && pick.every((a) => mg.myBet.includes(a));
  return (
    <>
      <Panel>
        <Label className="mb-2">Jak to działa</Label>
        <ul className="text-sm text-cream/80 leading-relaxed space-y-1.5 list-disc pl-4">
          <li>Obstaw <b>dwa</b> zwierzęta. Twoje pozostałe 3 żetony trafiają do puli ruchu – im więcej osób obstawi to samo zwierzę, tym mniej jego żetonów w puli.</li>
          <li>W swojej turze pobierasz <b>3 losowe żetony</b> i kładziesz je na polach <b>1, 2 i 3</b>.</li>
          <li>Na każdym polu rusza się zwierzę z <b>największą unikalną</b> liczbą żetonów – o tyle pól, ile wynosi numer pola. Remisy odpadają.</li>
          <li>Kolejność graczy jest <b>losowana</b> na początku każdej rundy.</li>
          <li>Zamiast pobierać żetony możesz <b>spasować</b> (raz na rundę, jedna osoba) – w kolejnej rundzie ruszasz się ostatni.</li>
          <li>Meta za polem {RACE_FIELDS}. Za Twoje zwierzęta: 1. miejsce +3, 2. +2, 3. +1, oba na podium +1. Oba na 1. i 2. miejscu = <b>immunitet</b>.</li>
          <li>Najwięcej punktów = wygrywasz stawkę (<b>{rewardInfo(mg)?.name}</b>). Najmniej – zostajesz kandydatem do eliminacji.</li>
        </ul>
      </Panel>
      <Panel className="border-blood/40">
        <Label className="mb-3">Twój zakład (tajny)</Label>
        <div className="grid grid-cols-5 gap-2">
          {ANIMALS.map((a) => (
            <button
              key={a}
              onClick={() => toggle(a)}
              className={`rounded-[3px] border-2 py-3 flex flex-col items-center gap-1 transition-all ${pick.includes(a) ? 'bg-gold text-ink border-ink -translate-y-1' : 'bg-ink border-cream/20'}`}
            >
              <span className="text-3xl leading-none">{E(a)}</span>
              <span className="text-[11px] font-semibold">{ANIMAL_INFO[a].name}</span>
            </button>
          ))}
        </div>
        <Button className="w-full mt-4" disabled={pick.length !== 2 || saved} busy={busy} onClick={() => run('bet', { animals: pick })}>
          {saved ? 'Zakład przyjęty' : mg.myBet ? 'Zmień zakład' : 'Obstawiam'}
        </Button>
        <p className="font-mono text-[11px] text-cream/45 mt-3 text-center">
          Obstawiło: {mg.betCount}/{mg.participantCount}. Zakład możesz zmienić, dopóki host nie zamknie obstawiania.
        </p>
      </Panel>
    </>
  );
}

/* ------------------------------ my bet ------------------------------ */

const PLACE_PTS = { 1: 3, 2: 2, 3: 1 };

/** Your two animals: where they are, their place right now and what they'd score if the race ended now. */
function MyBet({ mg }) {
  const order = [...ANIMALS].sort((a, b) => mg.positions[b] - mg.positions[a]);
  // Shared position = shared place (shown as the better one).
  const placeOf = (a) => 1 + order.filter((x) => mg.positions[x] > mg.positions[a]).length;
  const [a, b] = mg.myBet;
  const pa = placeOf(a);
  const pb = placeOf(b);
  const pts = (PLACE_PTS[pa] || 0) + (PLACE_PTS[pb] || 0) + (pa <= 3 && pb <= 3 ? 1 : 0);
  const immunity = pa <= 2 && pb <= 2;
  return (
    <Panel className="!border-gold/50">
      <div className="flex items-center justify-between mb-3">
        <Label>
          <span className="text-gold">Twój zakład</span>
        </Label>
        <span className="font-mono text-[10px] text-cream/40">widzisz tylko Ty</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {mg.myBet.map((x) => {
          const place = placeOf(x);
          const pos = Math.min(mg.positions[x], RACE_FIELDS + 1);
          return (
            <div key={x} className="rounded-[3px] bg-gold/10 border border-gold/40 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-3xl leading-none">{E(x)}</span>
                <div className="min-w-0">
                  <div className="font-semibold leading-tight">{ANIMAL_INFO[x].name}</div>
                  <div className="font-mono text-[11px] text-cream/55">{pos > RACE_FIELDS ? 'na mecie' : pos === 0 ? 'na starcie' : `pole ${pos}/${RACE_FIELDS}`}</div>
                </div>
              </div>
              <div className="mt-2 h-1.5 bg-cream/10">
                <div className="h-full bg-gold transition-[width] duration-700" style={{ width: `${(pos / (RACE_FIELDS + 1)) * 100}%` }} />
              </div>
              <div className={`mt-1.5 font-display text-lg leading-none ${place <= 3 ? 'text-gold' : 'text-cream/45'}`}>{place}. miejsce</div>
            </div>
          );
        })}
      </div>
      <p className="font-mono text-[11px] text-cream/55 mt-3">
        Gdyby wyścig skończył się teraz: <b className="text-cream">+{pts} pkt</b>
        {immunity && <span className="text-gold"> + immunitet</span>}
        {mg.final ? '' : '. Pilnuj ich żetonów!'}
      </p>
    </Panel>
  );
}

/* ------------------------------- track ------------------------------ */

function Track({ positions, myBet }) {
  const cells = RACE_FIELDS + 2; // start + RACE_FIELDS + meta
  return (
    <Panel className="!px-3">
      <div className="flex items-center justify-between mb-2 px-1">
        <Label>Tor</Label>
        <span className="font-mono text-[10px] text-cream/40">START · 1–12 · META</span>
      </div>
      <div className="space-y-1.5">
        {ANIMALS.map((a) => {
          const pos = Math.min(positions[a], RACE_FIELDS + 1);
          const mine = myBet?.includes(a);
          return (
            <div key={a} className={`grid gap-[2px] rounded-[3px] ${mine ? 'ring-1 ring-gold/70' : ''}`} style={{ gridTemplateColumns: `repeat(${cells}, minmax(0, 1fr))` }}>
              {Array.from({ length: cells }, (_, i) => (
                <div
                  key={i}
                  className={`h-7 flex items-center justify-center text-[17px] leading-none ${
                    i === 0 ? 'bg-cream/10' : i === cells - 1 ? 'bg-[repeating-conic-gradient(#F4EAD5_0_25%,#0E0D0C_0_50%)] bg-[length:8px_8px]' : i % 2 ? 'bg-ink-soft' : 'bg-ink'
                  }`}
                >
                  {i === pos && <span className="drop-shadow-[0_1px_0_#000]">{E(a)}</span>}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {myBet && (
        <p className="font-mono text-[11px] text-cream/50 mt-2 px-1">
          Twoje zwierzęta: {myBet.map((a) => `${E(a)} ${ANIMAL_INFO[a].name}`).join(', ')}
        </p>
      )}
    </Panel>
  );
}

/* ------------------------------ my turn ----------------------------- */

function MyTurn({ mg, run, busy }) {
  const turn = mg.turn;
  const [fields, setFields] = useState([]);

  useEffect(() => setFields(turn.drawn ? turn.drawn.map(() => null) : []), [turn.drawn?.join()]);

  if (turn.step === 'placing')
    return (
      <Panel className="!border-gold/60">
        <div className="kicker text-gold">Twoja tura</div>
        <Title className="mt-1">Rozłóż żetony</Title>
        <div className="space-y-2 mt-4">
          {turn.drawn.map((a, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="text-3xl w-10 text-center">{E(a)}</span>
              <div className="flex-1 grid grid-cols-3 gap-2">
                {[1, 2, 3].map((f) => (
                  <button
                    key={f}
                    onClick={() => setFields((fs) => fs.map((x, j) => (j === i ? f : x)))}
                    className={`rounded-[3px] border-2 py-2 font-display text-xl ${fields[i] === f ? 'bg-gold text-ink border-ink' : 'bg-ink border-cream/20'}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <Button className="w-full mt-4" disabled={fields.some((f) => !f)} busy={busy} onClick={() => run('place', { fields })}>
          Połóż żetony
        </Button>
      </Panel>
    );

  return (
    <Panel className="!border-gold/60">
      <div className="kicker text-gold">Twoja tura</div>
      <Title className="mt-1">Co robisz?</Title>
      <div className="grid gap-2 mt-4">
        <Button busy={busy} icon="dice" onClick={() => run('draw')}>
          Pobierz 3 żetony
        </Button>
        <Button variant="ghost" busy={busy} disabled={!!mg.passedId} onClick={() => run('pass')}>
          {mg.passedId ? 'Ktoś już spasował w tej rundzie' : 'Pasuj (ruszysz się ostatni w kolejnej rundzie)'}
        </Button>
      </div>
    </Panel>
  );
}

function WaitingTurn({ mg, nick }) {
  const step = { decide: 'decyduje…', placing: 'rozkłada żetony…' }[mg.turn.step];
  return (
    <Panel className="text-center">
      <Icon name="clock" size={30} stroke={1.3} className="mx-auto text-cream/50" />
      <p className="mt-2">
        Tura: <b>{nick(mg.turn.playerId)}</b> <span className="text-cream/60">– {step}</span>
      </p>
    </Panel>
  );
}

/* ------------------------------- board ------------------------------ */

function Board({ board, roundPool }) {
  return (
    <Panel>
      <Label className="mb-2">Pola ruchu (ta runda)</Label>
      <div className="grid grid-cols-3 gap-2">
        {[1, 2, 3].map((f) => {
          const entries = Object.entries(board[f]).filter(([, n]) => n > 0);
          return (
            <div key={f} className="rounded-[3px] border border-cream/15 bg-ink p-2 min-h-[5.5rem]">
              <div className="font-display text-2xl text-gold leading-none">{f}</div>
              <div className="mt-1.5 space-y-0.5 text-sm">
                {entries.length ? entries.map(([a, n]) => <div key={a}>{E(a)} ×{n}</div>) : <span className="text-cream/30 text-xs">pusto</span>}
              </div>
            </div>
          );
        })}
      </div>
      {roundPool && (
        <p className="font-mono text-[11px] text-cream/50 mt-3">
          W puli zostało: {ANIMALS.map((a) => `${E(a)}${roundPool[a]}`).join('  ')}
        </p>
      )}
    </Panel>
  );
}

function RoundResult({ entry }) {
  return (
    <Panel className="border-gold/40">
      <Label className="mb-2">Wynik rundy {entry.round}</Label>
      <div className="space-y-1.5 text-sm">
        {entry.fields.map((f) => (
          <div key={f.field} className="flex items-center gap-3">
            <span className="font-display text-xl text-gold w-5">{f.field}</span>
            <span className="flex-1 text-cream/60 text-xs">
              {Object.entries(f.counts)
                .filter(([, n]) => n > 0)
                .map(([a, n]) => `${E(a)}${n}`)
                .join(' ') || 'pusto'}
            </span>
            <span className="font-semibold">
              {f.winner ? `${E(f.winner)} +${f.moved}` : 'remis – nikt'}
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* ------------------------------- order ------------------------------ */

function Order({ mg, nick, me }) {
  if (!mg.order?.length) return null;
  return (
    <Panel>
      <Label className="mb-2">Kolejka – runda {mg.round}</Label>
      <div className="flex flex-wrap gap-1.5">
        {mg.order.map((id, i) => {
          const current = mg.turn?.playerId === id;
          const done = mg.stage !== 'turns' || mg.order.indexOf(mg.turn?.playerId) > i;
          return (
            <span key={id} className={`text-xs rounded-full px-2.5 py-1 border ${current ? 'bg-gold text-ink border-ink font-semibold' : done ? 'border-cream/10 text-cream/35' : 'border-cream/25'} ${id === me.id ? 'underline' : ''}`}>
              {i + 1}. {nick(id)}
              {mg.passedId === id && ' · pas'}
            </span>
          );
        })}
      </div>
    </Panel>
  );
}

/** Final standings – shown above the nomination once the race is over. */
export function RaceSummary({ state }) {
  const { me, players, minigame: mg } = state;
  if (!mg.final) return null;
  const nick = (id) => players.find((p) => p.id === id)?.nick ?? '?';
  const { standings, points, immunity, candidates } = mg.final;
  const rows = Object.entries(mg.ranking).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <Track positions={mg.positions} myBet={mg.myBet} />
      <Panel>
        <Label className="mb-2">Meta</Label>
        <div className="flex justify-between text-center">
          {standings.map((a, i) => (
            <div key={a} className={i < 3 ? '' : 'opacity-45'}>
              <div className="text-3xl">{E(a)}</div>
              <div className="font-display text-lg">{i + 1}.</div>
            </div>
          ))}
        </div>
      </Panel>
      <Panel>
        <Label className="mb-2">Punkty</Label>
        <div className="space-y-1">
          {rows.map(([id, s], i) => (
            <div key={id} className={`flex items-center justify-between gap-2 rounded-[3px] px-3 py-1.5 ${id === me.id ? 'bg-blood/30' : ''}`}>
              <span className="truncate">
                {i + 1}. {nick(id)} <span className="text-cream/50">{mg.bets?.[id]?.map(E).join('')}</span>
              </span>
              <span className="flex items-center gap-2 shrink-0">
                {immunity.includes(id) && <Icon name="shield" size={14} className="text-gold" />}
                {candidates.includes(id) && <Badge tone="red">kandydat</Badge>}
                <span className="text-xs text-cream/45">+{points[id] ?? 0}</span>
                <span className="font-display">{s}</span>
              </span>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
