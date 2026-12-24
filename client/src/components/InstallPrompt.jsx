import { useEffect, useState } from 'react';
import { useConsent } from '../lib/consent.js';
import { installSnoozed, promptInstall, snoozeInstall, useInstallMode } from '../lib/install.js';
import Icon from './Icon.jsx';
import { Button, Modal, useToast } from './ui.jsx';

const ADD_STEPS = [
  { icon: 'addBox', text: <>Przewiń listę w dół i wybierz <b>Do ekranu głównego</b></> },
  { icon: 'check', text: <>Stuknij <b>Dodaj</b> w prawym górnym rogu</> },
];

const STEPS = {
  'ios-safari-menu': [
    { icon: 'dots', text: <>Stuknij <b>•••</b> obok paska adresu, a potem <b>Udostępnij</b></> },
    ...ADD_STEPS,
  ],
  'ios-safari': [{ icon: 'iosShare', text: <>Stuknij <b>Udostępnij</b> na pasku Safari</> }, ...ADD_STEPS],
  'ios-other': [{ icon: 'iosShare', text: <>Stuknij <b>Udostępnij</b> przy pasku adresu lub w menu przeglądarki</> }, ...ADD_STEPS],
  'ios-inapp': [
    { icon: 'copy', text: <>Skopiuj link przyciskiem poniżej</> },
    { icon: 'link', text: <>Otwórz <b>Safari</b> i wklej go w pasku adresu</> },
    { icon: 'addBox', text: <>Tam pokażemy, jak dodać grę do ekranu głównego</> },
  ],
};

/** Home-screen popup encouraging to install the app + a small link to reopen it. */
export default function InstallPrompt() {
  const mode = useInstallMode();
  const consent = useConsent();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Let the intro animation finish and never cover the cookie popup.
  useEffect(() => {
    if (!mode || !consent || installSnoozed()) return;
    const id = setTimeout(() => setOpen(true), 2500);
    return () => clearTimeout(id);
  }, [mode, consent]);

  if (!mode) return null;

  const close = (days = 7) => {
    snoozeInstall(days);
    setOpen(false);
  };

  const install = async () => {
    setBusy(true);
    snoozeInstall(7);
    try {
      if (await promptInstall()) toast('Instalujemy – szukaj kozła na ekranie głównym', 'success');
    } catch {
      toast('Nie udało się otworzyć instalacji', 'error');
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      toast('Link skopiowany – wklej go w Safari', 'success');
    } catch {
      toast(`Wpisz w Safari: ${window.location.host}`);
    }
  };

  const steps = STEPS[mode];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-5 inline-flex items-center gap-2 py-2 font-mono text-xs text-cream/60 underline underline-offset-4">
        <Icon name="download" size={15} />
        Pobierz aplikację na telefon
      </button>

      <Modal open={open} onClose={() => close()}>
        <div role="dialog" aria-modal="true" aria-labelledby="install-title">
          <div className="flex items-center gap-4">
            <img src="/icons/icon-192.png" alt="" className="w-16 h-16 shrink-0" />
            <div>
              <div className="kicker text-blood">Aplikacja</div>
              <h2 id="install-title" className="font-display text-[1.75rem] leading-none mt-1">
                Miej mafię pod ręką
              </h2>
            </div>
          </div>
          <p className="mt-4 font-mono text-sm leading-snug text-ink/75">
            {steps ? 'Dodaj grę do ekranu głównego. Bez App Store, w trzech krokach:' : 'Zainstaluj grę na telefonie. Pełny ekran i własna ikona, bez sklepu z aplikacjami.'}
          </p>

          {steps && (
            <ol className="mt-4 divide-y divide-ink/15 border-y border-ink/15">
              {steps.map((s, i) => (
                <li key={i} className="flex items-center gap-3 py-3">
                  <span className="font-display text-xl w-5 text-blood">{i + 1}</span>
                  <span className="flex-1 text-[15px] leading-snug">{s.text}</span>
                  <span className="w-10 h-10 shrink-0 flex items-center justify-center bg-ink text-cream rounded-[3px]">
                    <Icon name={s.icon} size={20} />
                  </span>
                </li>
              ))}
            </ol>
          )}

          <div className="mt-5 flex flex-col gap-2">
            {mode === 'android' && (
              <Button icon="download" busy={busy} onClick={install}>
                Zainstaluj
              </Button>
            )}
            {mode === 'ios-inapp' && (
              <Button icon="copy" onClick={copyLink}>
                Kopiuj link
              </Button>
            )}
            {steps && mode !== 'ios-inapp' && (
              <Button icon="check" onClick={() => close(365)}>
                Gotowe, dodane
              </Button>
            )}
            <button type="button" onClick={() => close()} className="py-3 font-cond uppercase tracking-[0.14em] text-sm text-ink/65">
              Nie teraz
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
