/* global __PRIVACY_ADMIN__ */
import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { adsEnabled, saveConsent, useConsent, useConsentReopened } from '../lib/consent.js';
import { Button, Modal } from './ui.jsx';

/**
 * First visit: cookies and privacy (GDPR + ePrivacy). Rules to keep when editing:
 * refusing is as easy and as visible as accepting, nothing optional loads before a choice,
 * and the policy is information – never something to "accept" together with cookies.
 * Hidden on the policy page itself, so it can be read before answering.
 */
export default function ConsentPopup() {
  const consent = useConsent();
  const reopened = useConsentReopened();
  const { pathname } = useLocation();
  const dialog = useRef(null);
  const open = reopened || (!consent && pathname !== '/prywatnosc');

  // Keyboard and screen readers must not wander off to the page behind.
  useEffect(() => {
    if (!open) return;
    const root = document.getElementById('root');
    root.inert = true;
    const id = requestAnimationFrame(() => dialog.current?.focus());
    return () => {
      cancelAnimationFrame(id);
      root.inert = false;
    };
  }, [open]);

  const policy = (
    <Link to="/prywatnosc" className="font-semibold underline underline-offset-2">
      Polityce prywatności
    </Link>
  );

  return (
    <Modal open={open} dismissable={false}>
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="consent-title" className="outline-none">
        <h2 id="consent-title" className="font-display text-[1.6rem] leading-none">
          {adsEnabled ? 'Zgoda na cookies reklamowe' : 'Cookies i prywatność'}
        </h2>
        <div className="mt-4 space-y-2.5 text-[14px] leading-snug text-ink/90">
          {adsEnabled ? (
            <>
              <p>
                <b>Niezbędne, zawsze włączone:</b> pamięć telefonu przechowuje Twoje miejsce w grze i ustawienia. Odwiedziny liczymy bez cookies.
              </p>
              <p>
                <b>Reklamowe, tylko za Twoją zgodą:</b> Google i jego partnerzy zapisują i odczytują cookies oraz przetwarzają m.in. adres IP, żeby pokazywać reklamy, dopasowywać je do Ciebie i mierzyć ich skuteczność.
              </p>
              <p>Zgoda jest dobrowolna: bez niej zagrasz tak samo. Wycofasz ją w każdej chwili przyciskiem „Cookies” na stronie głównej. Zapytamy ponownie po 6 miesiącach.</p>
              <p>Nie masz 16 lat? Odmów albo poproś o decyzję rodzica lub opiekuna.</p>
              <p>Administrator: {__PRIVACY_ADMIN__}. Szczegóły w {policy}.</p>
            </>
          ) : (
            <>
              <p>Zapisujemy na tym telefonie tylko to, czego wymaga gra: Twoje miejsce w grze i ustawienia. Nie używamy cookies reklamowych ani śledzących, a odwiedziny liczymy bez cookies.</p>
              <p>
                Administrator: {__PRIVACY_ADMIN__}. O tym, jakie dane przetwarzamy i jakie masz prawa, przeczytasz w {policy}.
              </p>
            </>
          )}
        </div>
        {adsEnabled ? (
          // Same variant, size and row on purpose: neither choice may be favoured.
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button variant="dark" className="!px-2" onClick={() => saveConsent(false)}>
              Odmawiam
            </Button>
            <Button variant="dark" className="!px-2" onClick={() => saveConsent(true)}>
              Zgadzam się
            </Button>
          </div>
        ) : (
          <Button className="mt-5 w-full" onClick={() => saveConsent(false)}>
            Rozumiem
          </Button>
        )}
      </div>
    </Modal>
  );
}
