import { useEffect, useRef, useState } from 'react';
import { Diamonds, GoatMark } from '../components/Logo.jsx';
import { Button } from '../components/ui.jsx';
import { loadAds, showStartAd } from '../lib/ads.js';
import { useConsent } from '../lib/consent.js';
import { gsap, useGSAP } from '../lib/motion.js';

/** Between the lobby and the role reveal: one tap → ad (if there is one) → game. */
export default function StartGate({ onDone }) {
  const scope = useRef(null);
  const consent = useConsent();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadAds();
  }, [consent]);

  useGSAP(() => gsap.from('[data-in]', { autoAlpha: 0, y: 18, stagger: 0.12, duration: 0.5 }), { scope });

  const enter = async () => {
    setBusy(true);
    await showStartAd();
    onDone();
  };

  return (
    <div ref={scope} className="room min-h-dvh flex flex-col items-center justify-center px-8 text-center">
      <div data-in>
        <GoatMark className="w-32" animated />
      </div>
      <h1 data-in className="mt-6 font-display text-[2.6rem] leading-none">
        Drzwi zamknięte
      </h1>
      <div data-in>
        <Diamonds className="mt-4" />
      </div>
      <p data-in className="mt-5 font-mono text-sm text-cream/60 max-w-[18rem]">
        Role rozdane. Zanim poznasz swoją, może pojawić się krótka reklama.
      </p>
      <div data-in className="mt-8">
        <Button icon="door" busy={busy} onClick={enter}>
          Wchodzę do gry
        </Button>
      </div>
    </div>
  );
}
