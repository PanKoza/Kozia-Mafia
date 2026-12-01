import { useCallback, useEffect, useRef, useState } from 'react';
import Countdown from '../../components/Countdown.jsx';
import Icon from '../../components/Icon.jsx';
import { HAPTIC, vibrate } from '../../lib/haptics.js';
import { CARD_INFO, SPECIAL } from '../../lib/labels.js';
import { gsap, reducedMotion, useGSAP } from '../../lib/motion.js';

/* ------------------------------------------------------------------ */
/* Rules of every minigame – shown in the animated intro and the rules tab */
/* ------------------------------------------------------------------ */

export const MINIGAME_RULES = {
  war: {
    icon: 'swords',
    title: 'Wojna',
    tagline: 'Karty, sojusze i jedna rola do wzięcia',
    steps: [
      ['users', 'Co rundę losowe pary. Każdy ma talię 2–A i każdej karty używa tylko raz.'],
      ['spade', 'Oboje w tajemnicy wykładacie kartę – wyższa wygrywa punkt.'],
      ['bolt', 'Remis = WOJNA! Wykładacie kolejne karty, a stawka rośnie o 1.'],
      ['trophy', 'Najwięcej punktów po wszystkich rundach – nominujesz kogoś (albo siebie) na rolę.'],
    ],
  },
  market: {
    icon: 'basket',
    title: 'Targ',
    tagline: 'Handel, zmowy i tajne ceny',
    steps: [
      ['basket', 'Masz 2 rodzaje owoców. Ilu jest sprzedawców danego owocu – tylu jest na niego kupców.'],
      ['chat', 'Każda runda: najpierw negocjacje, potem w tajemnicy ustalasz ceny od $1 do $5.'],
      ['coin', 'Cały popyt na owoc zgarnia najniższa cena (remis = podział). Zmowa się opłaca… dopóki ktoś nie podetnie ceny.'],
      ['swap', 'Żetony: Zmiana owocu (ogłaszana wszystkim) i Sekret (ukrywa wyniki owocu). Po jednym, max 1 na rundę.'],
      ['trophy', '4 rundy. Najwięcej pieniędzy = nominacja na rolę.'],
    ],
  },
  race: {
    icon: 'flag',
    title: 'Wyścig',
    tagline: 'Pięć zwierząt, jedna meta',
    steps: [
      ['eye', 'Obstaw w tajemnicy 2 z 5 zwierząt: Pies, Koń, Żółw, Zając, Orzeł.'],
      ['dice', 'W swojej turze bierzesz 3 losowe żetony i kładziesz je na polach 1, 2 i 3. Możesz spasować – raz na rundę, wtedy w następnej ruszasz ostatni.'],
      ['bolt', 'Na każdym polu rusza zwierzę z największą UNIKALNĄ liczbą żetonów – o tyle pól, ile wynosi numer pola.'],
      ['trophy', 'Za metę: 1. miejsce +3, 2. +2, 3. +1, oba na podium +1. Najlepszy nominuje Medyka, najsłabszy zostaje kandydatem do eliminacji.'],
      ['shield', 'Oba Twoje zwierzęta na 1. i 2. miejscu = immunitet w najbliższych obradach!'],
    ],
  },
  trust: {
    icon: 'hand',
    title: 'Kozi Pakt',
    tagline: 'Zaufanie albo zdrada',
    steps: [
      ['users', 'Co rundę losowe pary – od razu wiesz, z kim grasz. Rozmawiajcie, obiecujcie, przysięgajcie…'],
      ['knife', 'Potem w tajemnicy: Współpraca albo Zdrada.'],
      ['coin', 'Oboje współpraca 3:3 · zdrada ufnego 5:0 · obie zdrady 1:1. Brak decyzji = współpraca.'],
      ['hush', 'Wynik pary znacie tylko Wy – publicznie widać jedynie liczbę zdrad. Można kłamać!'],
      ['double', 'Raz na grę „Va banque” podwaja Twoje punkty w rundzie. Ostatnia runda liczy się x2.'],
    ],
  },
  poker: {
    icon: 'spade',
    title: 'Kozi Poker',
    tagline: "Texas Hold'em przy jednym stole",
    steps: [
      ['chip', 'Każdy zaczyna z 1000 żetonów. Ciemne 10/20 podwajają się co 10 rozdań.'],
      ['spade', 'Dostajesz 2 karty, na stół trafia 5 wspólnych. Najlepszy układ z 5 kart zgarnia pulę.'],
      ['hand', 'W swojej kolejce: czekaj, sprawdź, podbij, all-in albo pas. Zbyt długo myślisz – automatycznie czekasz albo pasujesz.'],
      ['clock', 'Gdy czas stołu minie, wygrywa największy stos.'],
    ],
  },
  memory: {
    icon: 'brain',
    title: 'Pamięć Capo',
    tagline: 'Zapamiętaj, powtórz, przetrwaj',
    steps: [
      ['eye', 'Zobaczysz sekwencję – z każdym poziomem dłuższą.'],
      ['hand', 'Powtórz ją, stukając w tej samej kolejności.'],
      ['trophy', 'Masz jedną próbę. Wygrywa najdłuższa poprawna sekwencja (przy remisie – kto pierwszy).'],
    ],
  },
  blackjack: {
    icon: 'chip',
    title: 'Kozi Blackjack',
    tagline: 'Ty kontra krupier',
    steps: [
      ['coin', 'Masz 100 żetonów. Obstawiasz, ile chcesz (min. 5) – albo w ogóle nie grasz.'],
      ['spade', 'Zbliż się do 21, nie przekraczając. Krupier dobiera do 17. Blackjack płaci 3:2.'],
      ['double', 'Na dwóch pierwszych kartach możesz podwoić stawkę.'],
      ['trophy', 'Najwięcej żetonów, gdy kasyno się zamknie, wygrywa.'],
    ],
  },
  targets: {
    icon: 'target',
    title: 'Strzelnica Don Kozła',
    tagline: '20 sekund refleksu',
    steps: [
      ['target', 'Trafiaj mafiosów w kapeluszach: +1 pkt za każdego.'],
      ['x', 'Oszczędzaj obywateli – trafienie niewinnego to −2 pkt.'],
      ['trophy', 'Jedna próba, 20 sekund. Najwięcej punktów wygrywa.'],
    ],
  },
  pickpocket: {
    icon: 'wallet',
    title: 'Kieszonkowiec',
    tagline: 'Szybkie ręce, zimna krew',
    steps: [
      ['eye', '5 rund. Strażnik pilnuje portfela – czekaj, aż się odwróci.'],
      ['hand', 'Gdy pojawi się portfel, łap go jak najszybciej: im szybciej, tym więcej punktów (do 100).'],
      ['x', 'Złapiesz za wcześnie – przyłapany, 0 pkt w tej rundzie.'],
      ['trophy', 'Jedna próba. Najwięcej punktów wygrywa.'],
    ],
  },
};

/** Rules key of the current minigame (skill games are keyed by their game). */
export const rulesKey = (mg) => (mg.type === 'skill' ? mg.game : mg.type);

const rewardOf = (mg) =>
  mg.rewardRole ? { icon: SPECIAL[mg.rewardRole].icon, text: `Nominacja: ${SPECIAL[mg.rewardRole].name}` } : mg.card ? { icon: CARD_INFO[mg.card].icon, text: CARD_INFO[mg.card].full } : null;

const STEP_MS = 6500;

/* ------------------------------------------------------------------ */
/* Animated intro: title card → rule slides (story style) → "Gram!"     */
/* ------------------------------------------------------------------ */

export default function MinigameIntro({ state, act, onDone }) {
  const mg = state.minigame;
  const rules = MINIGAME_RULES[rulesKey(mg)];
  const reward = rewardOf(mg);
  const [phase, setPhase] = useState('title'); // title | rules
  const [step, setStep] = useState(0);
  const scope = useRef(null);

  const finish = useCallback(() => {
    const r = state.game.timer?.ready;
    if (r?.canVote && !r.me) act('ready', { ready: true }).catch(() => {});
    vibrate(HAPTIC.ok);
    if (reducedMotion() || !scope.current) return onDone();
    gsap.to(scope.current, { autoAlpha: 0, scale: 1.04, duration: 0.45, ease: 'power2.in', onComplete: onDone });
  }, [act, onDone, state.game.timer]);

  /* Title card: curtains, spotlight, icon spin, letters rise, reward stamp slams. */
  useGSAP(
    () => {
      vibrate(HAPTIC.dramatic);
      if (reducedMotion()) return void setPhase('rules');
      const tl = gsap.timeline({ onComplete: () => setPhase('rules') });
      tl.fromTo('[data-curtain-l]', { xPercent: 0 }, { xPercent: -100, duration: 0.9, ease: 'expo.inOut' }, 0.15)
        .fromTo('[data-curtain-r]', { xPercent: 0 }, { xPercent: 100, duration: 0.9, ease: 'expo.inOut' }, 0.15)
        .from('[data-spot]', { autoAlpha: 0, scale: 0.4, duration: 1.1, ease: 'power2.out' }, 0.4)
        .from('[data-ticon]', { scale: 0, rotate: -200, duration: 0.8, ease: 'back.out(1.8)' }, 0.55)
        .from('[data-tkick] span', { autoAlpha: 0, y: 8, stagger: 0.03, duration: 0.25 }, 0.8)
        .from('[data-ttitle] span', { yPercent: 120, rotate: 8, autoAlpha: 0, stagger: 0.045, duration: 0.6, ease: 'expo.out' }, 0.9)
        .from('[data-ttag]', { autoAlpha: 0, y: 12, duration: 0.45 }, 1.35)
        .from('[data-tstamp]', { scale: 3, rotate: -30, autoAlpha: 0, duration: 0.45, ease: 'back.out(2.2)', onStart: () => vibrate(HAPTIC.ok) }, 1.65)
        .to('[data-titlecard]', { autoAlpha: 0, y: -40, scale: 0.92, duration: 0.5, ease: 'power3.in' }, 3.3);
    },
    { scope }
  );

  /* Rule slide entrance. */
  useGSAP(
    () => {
      if (phase !== 'rules' || reducedMotion()) return;
      const tl = gsap.timeline();
      tl.fromTo('[data-slide]', { autoAlpha: 0, x: 60, rotate: 2 }, { autoAlpha: 1, x: 0, rotate: 0, duration: 0.55, ease: 'expo.out' })
        .from('[data-sicon]', { scale: 0, rotate: -120, duration: 0.6, ease: 'back.out(2)' }, 0.1)
        .from('[data-snum]', { autoAlpha: 0, y: -10, duration: 0.3 }, 0.15)
        .from('[data-sword]', { autoAlpha: 0, y: 14, filter: 'blur(4px)', stagger: 0.025, duration: 0.35, ease: 'power2.out' }, 0.25);
    },
    { scope, dependencies: [phase, step] }
  );

  /* Story-style auto advance. */
  const last = step >= (rules?.steps.length ?? 1) - 1;
  useEffect(() => {
    if (phase !== 'rules' || last) return;
    const id = setTimeout(() => setStep((s) => s + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [phase, step, last]);

  const go = (d) => {
    vibrate(HAPTIC.tap);
    setStep((s) => Math.max(0, Math.min(rules.steps.length - 1, s + d)));
  };

  if (!rules) return null;
  const [icon, text] = rules.steps[step];

  return (
    <div ref={scope} className="fixed inset-0 z-[62] bg-ink text-cream overflow-hidden flex flex-col safe-top safe-bottom">
      <div data-spot className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_50%_25%,rgba(232,181,58,.28),transparent_60%)]" />

      {phase === 'title' && (
        <>
          <div data-titlecard className="relative flex-1 flex flex-col items-center justify-center text-center px-6">
            <div data-ticon className="w-24 h-24 rounded-full border-2 border-gold text-gold flex items-center justify-center shadow-[0_0_40px_rgba(232,181,58,.35)]">
              <Icon name={rules.icon} size={46} stroke={1.3} />
            </div>
            <div data-tkick className="kicker text-cream/55 mt-7">
              {'Mini-gra'.split('').map((ch, i) => (
                <span key={i} className="inline-block">
                  {ch}
                </span>
              ))}
            </div>
            <h1 data-ttitle className="font-display text-[3.3rem] leading-[0.95] mt-2">
              {rules.title.split(' ').map((w, wi) => (
                <span key={wi} className="inline-block whitespace-nowrap mx-[0.12em]">
                  {w.split('').map((ch, i) => (
                    <span key={i} className="inline-block">
                      {ch}
                    </span>
                  ))}
                </span>
              ))}
            </h1>
            <p data-ttag className="font-mono text-sm text-cream/65 mt-3">
              {rules.tagline}
            </p>
            {reward && (
              <div data-tstamp className="stamp mt-8 !text-sm text-gold rotate-[-6deg] inline-flex items-center gap-2">
                <Icon name={reward.icon} size={16} /> {reward.text}
              </div>
            )}
          </div>
          <div data-curtain-l className="absolute inset-y-0 left-0 w-1/2 bg-blood shadow-[inset_-12px_0_30px_rgba(0,0,0,.5)]" />
          <div data-curtain-r className="absolute inset-y-0 right-0 w-1/2 bg-blood shadow-[inset_12px_0_30px_rgba(0,0,0,.5)]" />
          <button onClick={() => setPhase('rules')} className="absolute bottom-6 inset-x-0 mx-auto w-fit kicker !text-[10px] text-cream/40 safe-bottom">
            Dalej
          </button>
        </>
      )}

      {phase === 'rules' && (
        <>
          {/* Progress bars */}
          <div className="relative flex gap-1.5 px-4 pt-4">
            {rules.steps.map((_, i) => (
              <div key={i} className="flex-1 h-[3px] bg-cream/15 overflow-hidden">
                <div
                  key={i === step ? `run-${step}` : 'static'}
                  className="h-full bg-gold origin-left"
                  style={
                    i < step || (i === step && last)
                      ? { transform: 'scaleX(1)' }
                      : i === step
                        ? { animation: `km-intro-bar ${STEP_MS}ms linear forwards` }
                        : { transform: 'scaleX(0)' }
                  }
                />
              </div>
            ))}
          </div>
          <div className="relative flex items-center justify-between px-4 pt-3">
            <div className="flex items-center gap-2">
              <Icon name={rules.icon} size={18} className="text-gold" />
              <span className="font-display text-xl">{rules.title}</span>
            </div>
            <button onClick={finish} className="kicker !text-[10px] text-cream/45">
              Pomiń
            </button>
          </div>

          {/* Slide (tap left/right half to navigate) */}
          <div className="relative flex-1 flex items-center px-6">
            <button aria-label="Wstecz" className="absolute inset-y-0 left-0 w-1/3 z-10" onClick={() => go(-1)} />
            <button aria-label="Dalej" className="absolute inset-y-0 right-0 w-2/3 z-10" onClick={() => go(1)} />
            <div key={step} data-slide className="paper text-ink w-full px-6 pt-6 pb-7 shadow-[0_30px_60px_-20px_rgba(0,0,0,.9)]">
              <div className="flex items-center justify-between">
                <div data-sicon className="w-14 h-14 rounded-full border-2 border-ink text-blood flex items-center justify-center">
                  <Icon name={icon} size={28} stroke={1.5} />
                </div>
                <span data-snum className="font-display text-5xl text-ink/15">
                  {String(step + 1).padStart(2, '0')}
                </span>
              </div>
              <p className="mt-5 text-[19px] leading-snug font-semibold">
                {text.split(' ').map((w, i) => (
                  <span key={i} data-sword className="inline-block mr-[0.28em]">
                    {w}
                  </span>
                ))}
              </p>
            </div>
          </div>

          <div className="relative px-5 pb-5 space-y-3">
            {state.game.timer && (
              <div className="flex justify-center">
                <Countdown timer={state.game.timer} serverTime={state.serverTime} compact />
              </div>
            )}
            <button
              onClick={last ? finish : () => go(1)}
              className={`w-full font-cond uppercase tracking-[0.14em] text-[15px] px-5 py-3.5 rounded-[3px] border transition-colors duration-300 ${
                last ? 'bg-gold text-ink border-ink shadow-[0_5px_0_#0E0D0C]' : 'border-cream/30 text-cream'
              }`}
            >
              {last ? (mg.participating ? 'Rozumiem – gram!' : 'Rozumiem – kibicuję') : 'Dalej'}
            </button>
            {state.game.timer?.ready && (
              <p className="text-center font-mono text-[11px] text-cream/40">
                Gotowych: {state.game.timer.ready.count}/{state.game.timer.ready.total} – gdy wszyscy, gra startuje od razu
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
