import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { CARD_INFO, GAME_INFO, SPECIAL } from '../lib/labels.js';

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

/** Stawki, o które autopilot rozgrywa mini-gry (role, potem karty). */
export const AUTO_REWARD_LABELS = {
  ...Object.fromEntries(Object.entries(SPECIAL).map(([k, r]) => [k, `Rola: ${r.name}`])),
  ...Object.fromEntries(Object.entries(CARD_INFO).map(([k, c]) => [k, c.full])),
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
  const rewards = auto.rewards ?? [];
  const toggle = (list, k, on) => (on ? [...list, k] : list.filter((x) => x !== k));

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
          <span className="text-sm">Mini-gier dziennie (od dnia 3)</span>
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
        <div className={`mt-4 mb-1 text-xs uppercase tracking-widest ${muted}`}>O co się gra</div>
        <p className={`text-[11px] ${muted} mb-2`}>Dzień 1: gra o Ochroniarza → noc mafii. Dzień 2: gra o Szeryfa → obrady miasta. Od dnia 3: najpierw role, które się zwolniły, potem niezdobyte karty.</p>
        <div className="grid grid-cols-1 gap-1">
          {Object.entries(AUTO_REWARD_LABELS).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="w-4 h-4 accent-blood" checked={rewards.includes(k)} onChange={(e) => save({ rewards: toggle(rewards, k, e.target.checked) })} />
              {label}
            </label>
          ))}
        </div>
        <div className={`mt-4 mb-1 text-xs uppercase tracking-widest ${muted}`}>Pula mini-gier</div>
        <p className={`text-[11px] ${muted} mb-2`}>Do każdej roli i karty gra jest losowana z puli (bez powtórki ostatniej, jeśli się da).</p>
        <div className="grid grid-cols-1 gap-1">
          {Object.entries(GAME_INFO).map(([k, info]) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="w-4 h-4 accent-blood"
                checked={games.includes(k)}
                disabled={games.length === 1 && games.includes(k)}
                onChange={(e) => save({ games: toggle(games, k, e.target.checked) })}
              />
              <Icon name={info.icon} size={14} className="opacity-70" /> {info.name}
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}
