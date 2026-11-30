import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';

/** Server clock offset, so countdowns match on every phone even when device clocks differ. */
function useNow(serverTime) {
  // Measured when a new state arrives (serverTime changes) – good enough for second precision.
  const offset = useMemo(() => (serverTime ? serverTime - Date.now() : 0), [serverTime]);
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    setNow(Date.now() + offset);
    const id = setInterval(() => setNow(Date.now() + offset), 500);
    return () => clearInterval(id);
  }, [offset]);
  return now;
}

export const fmtLeft = (ms) => {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};

/** Autopilot countdown: "{label} za 1:23" (+ optional sub-timer, e.g. poker move). */
export default function Countdown({ timer, serverTime, className = '', compact = false }) {
  const now = useNow(serverTime);
  if (!timer) return null;
  const left = timer.deadline - now;
  const urgent = left <= 10000;
  return (
    <div className={`flex items-center gap-1.5 font-mono ${className}`} title={timer.early ? 'Wszyscy zdecydowali' : undefined}>
      <Icon name="clock" size={compact ? 13 : 15} className={urgent ? 'text-blood-light animate-pulse' : 'text-gold'} />
      <span className={`truncate ${compact ? 'text-[11px]' : 'text-sm'} text-cream/60`}>{timer.label}</span>
      <span className={`tabular-nums ${compact ? 'text-xs' : 'text-base'} ${urgent ? 'text-blood-light' : 'text-cream'}`}>{fmtLeft(left)}</span>
      {timer.sub && (
        <span className={`truncate ${compact ? 'text-[10px]' : 'text-xs'} text-cream/40`}>
          · {timer.sub.label} {fmtLeft(timer.sub.deadline - now)}
        </span>
      )}
    </div>
  );
}
