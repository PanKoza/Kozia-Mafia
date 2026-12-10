import { useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { HAPTIC, vibrate } from '../lib/haptics.js';
import { gameInfo, rewardInfo } from '../lib/labels.js';
import { gsap, reducedMotion, useGSAP } from '../lib/motion.js';

const ROW = 56; // px – height of one reel row
const SPINS = 5; // how many times the list of nicks passes by

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * "Who gets it?" – a slot-machine reel of nicks spins and stops.
 * Recipient: the reel lands on their own nick and the reward card flips open.
 * Chooser (role winner): lands on the nominee – only they know.
 * Everyone else: lands on "? ? ?" – the reward is handed out in secret.
 */
export default function RewardReveal({ state, onDone }) {
  const { me, players, minigame: mg } = state;
  const reward = rewardInfo(mg);
  const game = gameInfo(mg);
  const { mine, chooser } = mg.reveal;
  const nominee = players.find((p) => p.id === mg.nomineeId);
  const landing = mine ? me.nick : chooser && nominee ? nominee.nick : '? ? ?';
  const known = mine || (chooser && !!nominee);

  // Random order every time – the reel itself must not hint at anything.
  const reel = useMemo(() => {
    const nicks = players.filter((p) => p.alive).map((p) => p.nick);
    const rows = [];
    for (let i = 0; i < SPINS; i++) rows.push(...shuffle(nicks));
    rows.push(landing);
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mg.id]);

  const scope = useRef(null);
  const [done, setDone] = useState(false);
  const close = () => {
    vibrate(HAPTIC.tap);
    if (reducedMotion() || !scope.current) return onDone();
    gsap.to(scope.current, { autoAlpha: 0, scale: 1.04, duration: 0.4, ease: 'power2.in', onComplete: onDone });
  };

  useGSAP(
    () => {
      vibrate(HAPTIC.dramatic);
      const end = -(reel.length - 1) * ROW;
      if (reducedMotion()) {
        gsap.set('[data-reel]', { y: end });
        setDone(true);
        return;
      }
      const tl = gsap.timeline({ onComplete: () => setDone(true) });
      tl.from('[data-glow]', { autoAlpha: 0, scale: 0.5, duration: 1, ease: 'power2.out' }, 0)
        .from('[data-ricon]', { scale: 0, rotate: -180, duration: 0.7, ease: 'back.out(1.8)' }, 0.1)
        .from('[data-kick]', { autoAlpha: 0, y: 10, duration: 0.35 }, 0.35)
        .from('[data-rtitle] span', { yPercent: 110, autoAlpha: 0, stagger: 0.04, duration: 0.5, ease: 'expo.out' }, 0.45)
        .from('[data-machine]', { autoAlpha: 0, y: 30, scale: 0.94, duration: 0.5, ease: 'expo.out' }, 0.8)
        // The spin: fast, blurred, then a long dramatic slowdown.
        .fromTo('[data-reel]', { y: 0 }, { y: end, duration: 3.6, ease: 'power4.inOut' }, 1.0)
        .fromTo('[data-reel]', { filter: 'blur(0px)' }, { filter: 'blur(3px)', duration: 0.8, ease: 'power1.in' }, 1.0)
        .to('[data-reel]', { filter: 'blur(0px)', duration: 0.9, ease: 'power2.out' }, 3.5)
        .add(() => vibrate(known ? HAPTIC.dramatic : HAPTIC.ok), 4.6)
        .fromTo('[data-frame]', { boxShadow: '0 0 0px rgba(232,181,58,0)' }, { boxShadow: '0 0 38px rgba(232,181,58,.55)', duration: 0.3, yoyo: true, repeat: 1 }, 4.6)
        .from('[data-stamp]', { scale: 3, rotate: -28, autoAlpha: 0, duration: 0.45, ease: 'back.out(2.2)' }, 4.75)
        .from('[data-card]', { rotateY: 90, autoAlpha: 0, duration: 0.7, ease: 'back.out(1.5)' }, 5.1)
        .from('[data-after]', { autoAlpha: 0, y: 12, duration: 0.4 }, 5.5);
    },
    { scope }
  );

  const roleGame = reward?.kind === 'role';
  const title = roleGame ? `Kto zostaje: ${reward.name}?` : 'Kto zdobywa kartę?';

  return (
    <div ref={scope} className="fixed inset-0 z-[61] bg-ink text-cream overflow-hidden flex flex-col items-center justify-center px-6 safe-top safe-bottom" style={{ perspective: 900 }}>
      <div data-glow className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_50%_30%,rgba(232,181,58,.22),transparent_62%)]" />

      <div className="relative text-center">
        <div data-ricon className="mx-auto w-20 h-20 rounded-full border-2 border-gold text-gold flex items-center justify-center shadow-[0_0_40px_rgba(232,181,58,.3)]">
          <Icon name={reward?.icon ?? 'trophy'} size={38} stroke={1.3} />
        </div>
        <div data-kick className="kicker text-cream/50 mt-5">
          {game.name} · stawka
        </div>
        <h1 data-rtitle className="font-display text-[2.4rem] leading-[0.95] mt-2">
          {title.split(' ').map((w, i) => (
            <span key={i} className="inline-block mx-[0.12em]">
              {w}
            </span>
          ))}
        </h1>
      </div>

      {/* Slot machine */}
      <div data-machine className="relative w-full max-w-xs mt-8">
        <div data-frame className="relative frame bg-ink-soft border-2 border-gold/60 overflow-hidden" style={{ height: ROW * 3 }}>
          <div className="absolute inset-x-0 top-0 h-14 z-10 bg-gradient-to-b from-ink-soft to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-14 z-10 bg-gradient-to-t from-ink-soft to-transparent pointer-events-none" />
          <div className="absolute inset-x-3 z-10 border-y border-gold/50 pointer-events-none" style={{ top: ROW, height: ROW }} />
          <div data-reel className="absolute inset-x-0 will-change-transform" style={{ top: ROW }}>
            {reel.map((n, i) => {
              const last = i === reel.length - 1;
              return (
                <div
                  key={i}
                  className={`flex items-center justify-center font-display text-3xl truncate px-4 ${last ? (known ? 'text-gold' : 'text-blood-light tracking-[0.2em]') : 'text-cream/80'}`}
                  style={{ height: ROW }}
                >
                  {n}
                </div>
              );
            })}
          </div>
        </div>
        <div data-stamp className={`absolute -right-2 -top-4 z-20 stamp !text-xs rotate-[8deg] ${known ? 'text-gold' : 'text-blood-light'} bg-ink`}>
          {mine ? 'To Ty!' : chooser ? 'Twój wybór' : 'Ściśle tajne'}
        </div>
      </div>

      {/* Result */}
      <div className="relative w-full max-w-xs mt-7 min-h-[150px]">
        {mine ? (
          <div data-card className="paper text-ink px-5 py-4 text-center shadow-[0_30px_60px_-20px_rgba(0,0,0,.9)]">
            <div className="kicker text-ink/55">{roleGame ? 'Twoja nowa rola' : 'Twoja nowa karta'}</div>
            <div className="flex items-center justify-center gap-2 mt-1.5">
              <Icon name={reward?.icon} size={24} className="text-blood" />
              <span className="font-display text-2xl leading-none">{reward?.name}</span>
            </div>
            <p className="font-mono text-[11px] text-ink/65 mt-2">Nikt poza Tobą nie wie. Szczegóły w zakładce Akta – nie zdradź się!</p>
          </div>
        ) : (
          <p data-card className="font-mono text-sm text-cream/70 text-center leading-relaxed">
            {chooser
              ? `${nominee?.nick ?? '—'} zostaje: ${reward?.name}. Wiecie o tym tylko Wy dwoje.`
              : roleGame
                ? `Rola ${reward?.name} trafiła w czyjeś ręce. Może to Twój sąsiad… a może mafioza.`
                : `${reward?.name} trafiła do kogoś w tajemnicy. Uważaj, komu ufasz.`}
          </p>
        )}
        <button
          onClick={close}
          className={`mt-6 w-full font-cond uppercase tracking-[0.14em] text-[15px] px-5 py-3.5 rounded-[3px] border transition-colors duration-300 ${
            done ? 'bg-gold text-ink border-ink shadow-[0_5px_0_#0E0D0C]' : 'border-cream/30 text-cream'
          }`}
        >
          {done ? 'Rozumiem' : 'Pomiń'}
        </button>
      </div>
    </div>
  );
}
