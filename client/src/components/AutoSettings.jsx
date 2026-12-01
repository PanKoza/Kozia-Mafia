import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { CARD_INFO } from '../lib/labels.js';

/** Durations of the autopilot. unit 'min' = shown in minutes, stored in seconds. */
const FIELDS = [
  ['morning', 'Poranek (przed mini-grą)', 'min'],
  ['discussion', 'Dyskusja przed obradami', 'min'],
  ['vote', 'Obrady miasta (głosowanie)', 'min'],
  ['voteResult', 'Wyniki obrad → noc', 's'],
  ['night', 'Noc', 'min'],
  ['negotiation', 'Negocjacje w mini-grach', 'min'],
  ['decision', 'Decyzje / runda / zakłady', 's'],
  ['result', 'Pokazanie wyników rundy', 's'],
  ['turn', 'Tura (Wyścig, ruch w Pokerze)', 's'],
  ['skill', 'Gry zręcznościowe', 'min'],
  ['casino', 'Poker i Blackjack', 'min'],
  ['nomination', 'Nominacja zwycięzcy', 's'],
  ['intro', 'Zasady przed mini-grą (animacja)', 's'],
];

export const AUTO_GAME_LABELS = {
  war: 'Wojna (Szeryf)',
  market: 'Targ (Ochroniarz)',
  race: 'Wyścig (Medyk)',
  ...Object.fromEntries(Object.entries(CARD_INFO).map(([k, c]) => [k, `${c.game} (${c.name})`])),
};

function DurationInput({ value, unit, onCommit, cls }) {
  const shown = unit === 'min' ? Math.round((value / 60) * 10) / 10 : value;
  const [draft, setDraft] = useState(String(shown));
  useEffect(() => setDraft(String(shown)), [shown]);
  const commit = () => {
    const n = Number(String(draft).replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return setDraft(String(shown));
    const sec = Math.round(unit === 'min' ? n * 60 : n);
    if (sec !== value) onCommit(sec);
  };
  return (
    <span className="inline-flex items-center gap-1">
      <input
        inputMode="decimal"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className={`w-14 text-right rounded-[3px] px-2 py-1 font-mono text-sm outline-none ${cls}`}
      />
      <span className="text-xs opacity-60 w-6">{unit}</span>
    </span>
  );
}

/**
 * Autopilot switch + timings + which minigames the autopilot may pick.
 * onChange(patch) sends { settings: patch } to the server (admin or host-player).
 */
export default function AutoSettings({ auto, onChange, tone = 'dark', open = false }) {
  if (!auto) return null;
  const dark = tone === 'dark';
  const inputCls = dark ? 'bg-ink border border-cream/15 text-cream' : 'bg-white/70 border border-ink/30 text-ink';
  const muted = dark ? 'text-cream/50' : 'text-ink/60';
  const save = (patch) => onChange(patch).catch(() => {});
  const games = auto.games ?? [];

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-3">
        <input type="checkbox" className="w-5 h-5 accent-blood" checked={!!auto.enabled} onChange={(e) => save({ enabled: e.target.checked })} />
        <span className="font-semibold">Autopilot – gra toczy się sama</span>
      </label>
      <p className={`text-xs ${muted}`}>
        {auto.enabled
          ? 'Fazy i etapy mini-gier przełączają się same po upływie czasu. Gdy wszyscy zdecydują wcześniej, licznik skraca się do kilku sekund.'
          : 'Autopilot wyłączony – kolejne etapy uruchamia host („Dalej teraz” albo przyciski w panelu).'}
      </p>

      <details open={open} className={`rounded-[3px] border ${dark ? 'border-cream/10' : 'border-ink/20'} px-3 py-2`}>
        <summary className={`text-sm cursor-pointer ${muted}`}>Czasy i mini-gry</summary>
        <div className="flex items-center justify-between gap-3 py-2">
          <span className="text-sm">Mini-gier dziennie (od dnia 2)</span>
          <span className="inline-flex items-center gap-2">
            <button type="button" className={`w-7 h-7 rounded-[3px] ${inputCls}`} onClick={() => save({ perDay: Math.max(0, auto.perDay - 1) })}>
              <Icon name="minus" size={14} className="mx-auto" />
            </button>
            <span className="font-display text-xl w-5 text-center">{auto.perDay}</span>
            <button type="button" className={`w-7 h-7 rounded-[3px] ${inputCls}`} onClick={() => save({ perDay: Math.min(3, auto.perDay + 1) })}>
              <Icon name="plus" size={14} className="mx-auto" />
            </button>
          </span>
        </div>
        <div className="space-y-1.5">
          {FIELDS.map(([k, label, unit]) => (
            <div key={k} className="flex items-center justify-between gap-3">
              <span className="text-sm">{label}</span>
              <DurationInput value={auto[k]} unit={unit} cls={inputCls} onCommit={(v) => save({ [k]: v })} />
            </div>
          ))}
        </div>
        <div className={`mt-4 mb-1 text-xs uppercase tracking-widest ${muted}`}>Mini-gry w losowaniu</div>
        <p className={`text-[11px] ${muted} mb-2`}>Dzień 1: gry o wszystkie wolne role, potem pierwsza noc. Od dnia 2: najpierw role, które się zwolniły, potem niezdobyte karty.</p>
        <div className="grid grid-cols-1 gap-1">
          {Object.entries(AUTO_GAME_LABELS).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="w-4 h-4 accent-blood"
                checked={games.includes(k)}
                onChange={(e) => save({ games: e.target.checked ? [...games, k] : games.filter((x) => x !== k) })}
              />
              {label}
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}
