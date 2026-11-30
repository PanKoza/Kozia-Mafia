import { useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { Badge, Button, GameHeader, Label, Num, Panel, useAction } from '../../components/ui.jsx';
import { HAPTIC, vibrate } from '../../lib/haptics.js';
import { CARD_INFO } from '../../lib/labels.js';
import { useReveal } from '../../lib/motion.js';

const CHOICE = {
  coop: { label: 'Współpraca', icon: 'hand', tone: 'text-gold' },
  betray: { label: 'Zdrada', icon: 'knife', tone: 'text-blood-light' },
};

export default function TrustGame({ state, act }) {
  const { players, minigame: mg } = state;
  const nick = (id) => players.find((p) => p.id === id)?.nick ?? '?';
  const info = CARD_INFO[mg.card];
  const scope = useReveal([mg.stage, mg.round]);
  const last = mg.history.at(-1);

  if (mg.stage === 'finished')
    return (
      <div ref={scope} className="space-y-4">
        <GameHeader tone={mg.iWon ? 'red' : 'paper'} icon={mg.iWon ? info.icon : 'hand'} kicker={info.game} title={mg.iWon ? 'Wygrywasz!' : 'Koniec gry'}>
          {mg.iWon ? (
            <p className="font-mono text-sm">Zdobywasz <b>{info.full}</b>. Znajdziesz ją w zakładce Akta. Nikt nie wie, że ją masz.</p>
          ) : (
            <p className="font-mono text-sm text-ink/70">Twój wynik: {mg.myScore} pkt · miejsce {mg.myPlace}. Karta trafiła do kogoś innego…</p>
          )}
          <p className="font-mono text-[11px] mt-3 opacity-55">Czekamy, aż host zamknie mini-grę.</p>
        </GameHeader>
        <History mg={mg} nick={nick} />
      </div>
    );

  return (
    <div ref={scope} className="space-y-4">
      <GameHeader icon="hand" kicker={`Mini-gra · runda ${mg.round}/${mg.totalRounds}`} title="Kozi Pakt">
        <div className="flex gap-2 flex-wrap">
          <Badge tone="red">
            <Icon name={info.icon} size={11} /> Nagroda: {info.full}
          </Badge>
          {mg.stake > 1 && <Badge tone="gold">Ostatnia runda · stawka x2</Badge>}
        </div>
      </GameHeader>

      {mg.bye ? (
        <Panel className="text-center">
          <Icon name="clock" size={34} stroke={1.3} className="mx-auto text-cream/50" />
          <p className="mt-2">W tej rundzie pauzujesz (nieparzysta liczba graczy) i dostajesz +{2 * mg.stake} pkt.</p>
          <p className="font-mono text-xs text-cream/50 mt-2">Możesz za to podpowiadać innym… albo mieszać.</p>
        </Panel>
      ) : (
        <Partner mg={mg} nick={nick} />
      )}

      {mg.stage === 'negotiation' && <HowTo stake={mg.stake} />}
      {mg.stage === 'deciding' && !mg.bye && <Decide mg={mg} act={act} />}
      {mg.stage === 'deciding' && (
        <p className="text-center font-mono text-xs text-cream/50">
          Zdecydowało: {mg.decidedCount}/{mg.deciderCount}. Kto się nie zdecyduje, ten współpracuje.
        </p>
      )}
      {mg.stage === 'results' && last && <RoundResult last={last} nick={nick} />}

      <Panel>
        <div className="flex items-end justify-between">
          <div>
            <Label>Twoje punkty (tajne)</Label>
            <div className="font-display text-5xl text-gold mt-1">
              <Num value={mg.myScore ?? 0} />
            </div>
          </div>
          <div className="text-right font-mono text-xs text-cream/55">
            Żeton Va banque:
            <div className={mg.tokenLeft ? 'text-gold' : 'text-cream/30'}>{mg.tokenLeft ? 'dostępny' : 'zużyty'}</div>
          </div>
        </div>
      </Panel>

      <History mg={mg} nick={nick} />
    </div>
  );
}

function Partner({ mg, nick }) {
  return (
    <Panel className="!border-gold/50 text-center">
      <Label>Twój partner w tej rundzie</Label>
      <div className="font-display text-4xl mt-2">{nick(mg.partnerId)}</div>
      {mg.stage === 'negotiation' && <p className="font-mono text-xs text-cream/55 mt-2">Porozmawiajcie. Obiecujcie. Kłamcie. Host zaraz otworzy tajne decyzje.</p>}
    </Panel>
  );
}

function HowTo({ stake }) {
  const rows = [
    ['coop', 'coop', 3, 3],
    ['betray', 'coop', 5, 0],
    ['coop', 'betray', 0, 5],
    ['betray', 'betray', 1, 1],
  ];
  return (
    <Panel>
      <Label className="mb-2">Zasady</Label>
      <p className="text-sm text-cream/80 leading-relaxed">
        Każdy w tajemnicy wybiera <b>Współpracę</b> albo <b>Zdradę</b>. Wynik Waszej pary znacie tylko Wy dwoje – reszta dowie się jedynie, <b>ile zdrad</b> padło w rundzie. Możecie więc kłamać, kto kogo wystawił.
      </p>
      <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-x-3 gap-y-1 text-sm font-mono">
        <span className="text-cream/45 text-xs">Ty</span>
        <span className="text-cream/45 text-xs">Partner</span>
        <span className="text-cream/45 text-xs text-right">Punkty</span>
        {rows.map(([me, them, a, b]) => (
          <Row key={me + them} me={me} them={them} pts={`${a * stake} : ${b * stake}`} />
        ))}
      </div>
      <p className="text-xs text-cream/55 mt-3">
        Raz na grę możesz zagrać <b className="text-gold">Va banque</b> – podwaja Twoje punkty w danej rundzie. Ostatnia runda liczy się podwójnie. Najwięcej punktów zdobywa Kartę Weto (w sekrecie).
      </p>
    </Panel>
  );
}

const Row = ({ me, them, pts }) => (
  <>
    <span className={CHOICE[me].tone}>{CHOICE[me].label}</span>
    <span className={CHOICE[them].tone}>{CHOICE[them].label}</span>
    <span className="text-right">{pts}</span>
  </>
);

function Decide({ mg, act }) {
  const [choice, setChoice] = useState(mg.myChoice);
  const [double, setDouble] = useState(mg.myDouble);
  const [run, busy] = useAction(async () => {
    await act('trust_choose', { choice, double });
    vibrate(choice === 'betray' ? HAPTIC.dramatic : HAPTIC.ok);
  });
  const saved = mg.myChoice === choice && mg.myDouble === double;
  return (
    <Panel className="border-blood/40">
      <Label className="mb-3">Twoja tajna decyzja</Label>
      <div className="grid grid-cols-2 gap-3">
        {Object.entries(CHOICE).map(([k, c]) => (
          <button
            key={k}
            onClick={() => setChoice(k)}
            className={`rounded-[3px] border-2 py-5 flex flex-col items-center gap-2 transition-all ${
              choice === k ? (k === 'coop' ? 'bg-gold text-ink border-ink -translate-y-1' : 'bg-blood text-cream border-cream -translate-y-1') : 'bg-ink border-cream/20'
            }`}
          >
            <Icon name={c.icon} size={40} stroke={1.3} />
            <span className="font-display text-xl">{c.label}</span>
          </button>
        ))}
      </div>
      {(mg.tokenLeft || mg.myDouble) && (
        <label className="flex items-center gap-3 mt-4 text-sm cursor-pointer">
          <input type="checkbox" checked={double} onChange={(e) => setDouble(e.target.checked)} className="w-5 h-5 accent-gold" />
          <span>
            Zagraj <b className="text-gold">Va banque</b> – x2 punktów w tej rundzie (raz na grę)
          </span>
        </label>
      )}
      <Button className="w-full mt-4" disabled={!choice || saved} busy={busy} onClick={run}>
        {saved ? 'Decyzja zapisana – możesz ją jeszcze zmienić' : mg.myChoice ? 'Zmień decyzję' : 'Zatwierdzam'}
      </Button>
    </Panel>
  );
}

function RoundResult({ last, nick }) {
  const m = last.mine;
  return (
    <Panel className={m.them === 'betray' ? '!border-blood-light' : '!border-gold/50'}>
      <Label className="mb-2">Wynik rundy {last.round}</Label>
      {!m.partnerId ? (
        <p>Pauzowałeś w tej rundzie.</p>
      ) : (
        <div className="flex items-center justify-around text-center">
          <div>
            <div className="text-xs text-cream/50">Ty</div>
            <Icon name={CHOICE[m.me].icon} size={34} className={`mx-auto mt-1 ${CHOICE[m.me].tone}`} />
            <div className="text-sm">{CHOICE[m.me].label}</div>
          </div>
          <div className="font-display text-3xl text-gold">+{m.points}</div>
          <div>
            <div className="text-xs text-cream/50 truncate max-w-[6rem]">{nick(m.partnerId)}</div>
            <Icon name={CHOICE[m.them].icon} size={34} className={`mx-auto mt-1 ${CHOICE[m.them].tone}`} />
            <div className="text-sm">{CHOICE[m.them].label}</div>
          </div>
        </div>
      )}
      <p className="font-mono text-xs text-cream/55 mt-4 text-center">
        W całej rundzie: <b className="text-blood-light">{last.betrayals}</b> zdrad · <b className="text-gold">{last.mutualTrust}</b> par dotrzymało słowa.
      </p>
    </Panel>
  );
}

function History({ mg, nick }) {
  if (!mg.history.length) return null;
  return (
    <Panel>
      <Label className="mb-2">Twoje akta zaufania</Label>
      <div className="space-y-1.5 text-sm">
        {mg.history.map((h) => (
          <div key={h.round} className="flex justify-between gap-2">
            <span className="text-cream/50 w-16 shrink-0">Runda {h.round}</span>
            <span className="flex-1 truncate">
              {!h.mine.partnerId ? 'pauza' : (
                <>
                  {nick(h.mine.partnerId)}: <span className={CHOICE[h.mine.them].tone}>{CHOICE[h.mine.them].label.toLowerCase()}</span>
                </>
              )}
            </span>
            <span className="text-cream/45 text-xs shrink-0">zdrad: {h.betrayals}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}
