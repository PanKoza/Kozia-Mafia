import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import AutoSettings from '../components/AutoSettings.jsx';
import Countdown from '../components/Countdown.jsx';
import Icon from '../components/Icon.jsx';
import { Button, Modal, Panel, Rule, Title, useAction, useToast } from '../components/ui.jsx';

/* Host who also plays: everything here is spoiler-free – no roles, votes or secrets of others. */

/** Lobby: invite, game settings, autopilot, start. */
export function HostLobby({ state, hostAct }) {
  const toast = useToast();
  const { game, players, host, me } = state;
  const [run, busy] = useAction((type, payload) => hostAct(type, payload));
  const [confirm, setConfirm] = useState(false);
  const inviteUrl = `${window.location.origin}/join/${game.code}`;
  const s = host.settings;

  return (
    <Panel className="!border-gold/40 space-y-4">
      <Rule>
        <span className="text-gold flex items-center gap-2">
          <Icon name="crown" size={14} /> Jesteś hostem
        </span>
      </Rule>

      <div className="text-center">
        <div className="bg-white inline-block p-2.5 rounded-[4px]">
          <QRCodeSVG value={inviteUrl} size={150} fgColor="#121212" />
        </div>
        <div className="font-mono text-xs mt-2 break-all text-cream/60">{inviteUrl}</div>
        <div className="mt-1 text-sm">
          Hasło: <b className="font-mono text-gold text-lg">{host.password}</b>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <Button
            variant="ghost"
            className="!text-xs !px-2"
            icon="copy"
            onClick={() => {
              navigator.clipboard?.writeText(`Kozia Mafia – dołącz do gry: ${inviteUrl}\nHasło: ${host.password}`);
              toast('Skopiowano zaproszenie', 'success');
            }}
          >
            Kopiuj
          </Button>
          <Button
            variant="ghost"
            className="!text-xs !px-2"
            icon="share"
            onClick={() =>
              navigator.share
                ? navigator.share({ title: 'Kozia Mafia', text: `Dołącz do gry! Hasło: ${host.password}`, url: inviteUrl }).catch(() => {})
                : toast('Udostępnianie niedostępne – użyj Kopiuj', 'error')
            }
          >
            Udostępnij
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-sm">Liczba mafiozów</span>
        <span className="flex items-center gap-3">
          <Button variant="dark" className="!px-3 !py-1" onClick={() => run('settings', { mafiaCount: s.mafiaCount - 1 }).catch(() => {})}>
            −
          </Button>
          <span className="font-display text-3xl w-8 text-center">{s.mafiaCount}</span>
          <Button variant="dark" className="!px-3 !py-1" onClick={() => run('settings', { mafiaCount: s.mafiaCount + 1 }).catch(() => {})}>
            +
          </Button>
        </span>
      </div>
      <p className="text-xs text-cream/45 -mt-2">
        Sugestia dla {players.length} graczy: {Math.max(1, Math.round(players.length / 4))}. Ty też dostaniesz losową rolę.
      </p>
      <label className="flex items-center gap-3">
        <input type="checkbox" className="w-5 h-5 accent-blood" checked={s.revealRoles} onChange={(e) => run('settings', { revealRoles: e.target.checked }).catch(() => {})} />
        <span className="text-sm">Ujawniaj rolę po eliminacji</span>
      </label>

      <AutoSettings auto={s.auto} onChange={(patch) => run('auto_settings', { settings: patch })} />

      {players.length > 1 && (
        <details>
          <summary className="text-sm text-cream/50">Usuń gracza z poczekalni</summary>
          <div className="flex flex-wrap gap-2 mt-2">
            {players
              .filter((p) => p.id !== me.id)
              .map((p) => (
                <button key={p.id} className="inline-flex items-center gap-1.5 rounded-full bg-ink border border-cream/20 px-3 py-1 text-sm" onClick={() => run('kick', { playerId: p.id }).catch(() => {})}>
                  {p.nick} <Icon name="x" size={12} className="text-blood-light" />
                </button>
              ))}
          </div>
        </details>
      )}

      <Button className="w-full text-lg py-4" icon="play" busy={busy} onClick={() => setConfirm(true)}>
        Rozpocznij grę
      </Button>

      <Modal open={confirm} onClose={() => setConfirm(false)}>
        <p className="text-lg text-center">
          Rozpocząć grę? {players.length} graczy, {s.mafiaCount} mafiozów. Role zostaną wylosowane – także Twoja.
        </p>
        <div className="grid grid-cols-2 gap-3 mt-6">
          <Button variant="cream" onClick={() => setConfirm(false)}>
            Nie
          </Button>
          <Button busy={busy} onClick={() => run('start').catch(() => {}).finally(() => setConfirm(false))}>
            Tak
          </Button>
        </div>
      </Modal>
    </Panel>
  );
}

/** In-game host sheet: autopilot, skip countdown, announcements, abort. */
export function HostSheet({ state, hostAct, open, onClose }) {
  const toast = useToast();
  const { game, host, minigame } = state;
  const [run, busy] = useAction((type, payload) => hostAct(type, payload));
  const [text, setText] = useState('');
  const [ask, setAsk] = useState(null);
  if (!host) return null;
  const auto = host.settings.auto;

  return (
    <Modal open={open} onClose={onClose} tone="dark">
      <Title className="flex items-center gap-2">
        <Icon name="crown" size={22} className="text-gold" /> Panel hosta
      </Title>
      <p className="text-xs text-cream/45 mt-1">Tu nie widać ról ani głosów – możesz spokojnie grać.</p>

      <div className="mt-4 rounded-[3px] bg-ink border border-cream/10 p-3">
        {game.timer ? (
          <Countdown timer={game.timer} serverTime={state.serverTime} />
        ) : (
          <div className="text-sm text-cream/50">{auto?.enabled ? 'Brak odliczania w tej chwili.' : 'Autopilot wyłączony.'}</div>
        )}
        <Button
          variant="gold"
          className="w-full mt-3"
          icon="arrow"
          busy={busy}
          onClick={() => run('auto_skip').then(() => toast('Przechodzimy dalej', 'success')).catch(() => {})}
        >
          Dalej teraz
        </Button>
        <p className="text-[11px] text-cream/40 mt-2">Pomija odliczanie i od razu uruchamia następny etap (zakończenie głosowania, świt, następna runda…).</p>
      </div>

      <div className="mt-5">
        <AutoSettings auto={auto} onChange={(patch) => run('auto_settings', { settings: patch })} />
      </div>

      <div className="mt-5">
        <div className="kicker text-cream/50 mb-2">Ogłoszenie do wszystkich</div>
        <div className="flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="np. Obrady w salonie!" className="flex-1 min-w-0 rounded-[3px] bg-ink border border-cream/15 px-3 py-2 outline-none" />
          <Button
            className="!px-4"
            disabled={!text.trim()}
            onClick={() =>
              run('announce', { text })
                .then(() => {
                  setText('');
                  toast('Wysłano', 'success');
                })
                .catch(() => {})
            }
          >
            <Icon name="megaphone" size={18} />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 mt-5">
        <Button variant="ghost" className="!text-xs !px-2" disabled={!minigame} onClick={() => setAsk({ text: 'Przerwać mini-grę? Nagroda nie zostanie przyznana.', type: 'minigame_close' })}>
          Przerwij mini-grę
        </Button>
        <Button variant="danger" className="!text-xs !px-2" onClick={() => setAsk({ text: 'Zakończyć całą grę bez zwycięzcy? Role zostaną odkryte.', type: 'end_game' })}>
          Zakończ grę
        </Button>
      </div>

      {ask && (
        <div className="mt-4 rounded-[3px] border border-blood/50 p-3">
          <p className="text-sm">{ask.text}</p>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <Button variant="ghost" className="!text-xs" onClick={() => setAsk(null)}>
              Nie
            </Button>
            <Button variant="danger" className="!text-xs" busy={busy} onClick={() => run(ask.type).catch(() => {}).finally(() => setAsk(null))}>
              Tak
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/**
 * Host's one-tap skip next to the countdown. First tap arms it ("Na pewno?"), second tap within 3 s
 * skips – so a vote or the night isn't ended by accident.
 */
export function SkipButton({ hostAct, className = '' }) {
  const toast = useToast();
  const [armed, setArmed] = useState(false);
  const [run, busy] = useAction(() => hostAct('auto_skip'));
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  return (
    <button
      disabled={busy}
      onClick={() => {
        if (!armed) return setArmed(true);
        setArmed(false);
        run()
          .then(() => toast('Pominięto odliczanie', 'success'))
          .catch(() => {});
      }}
      className={`shrink-0 inline-flex items-center gap-1 rounded-[3px] border px-2.5 py-1 font-cond uppercase tracking-[0.12em] text-[11px] transition-colors disabled:opacity-40 ${
        armed ? 'bg-gold text-ink border-gold' : 'border-gold/50 text-gold'
      } ${className}`}
    >
      <Icon name="arrow" size={13} />
      {armed ? 'Na pewno?' : 'Pomiń'}
    </button>
  );
}
