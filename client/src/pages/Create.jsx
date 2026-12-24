import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { GoatMark } from '../components/Logo.jsx';
import { Button, Input, useToast } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { HAPTIC, vibrate } from '../lib/haptics.js';
import { gsap, useGSAP } from '../lib/motion.js';
import { session } from '../lib/storage.js';

/** Public "create a game" page – the creator becomes the game's host and plays too. */
export default function Create() {
  const scope = useRef(null);
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ name: 'Kozia Mafia', password: '', nick: '', mafiaCount: 2, revealRoles: true, autopilot: true });
  const [busy, setBusy] = useState(false);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  useGSAP(
    () => {
      gsap.from('[data-slip]', { y: 60, autoAlpha: 0, duration: 0.7, ease: 'expo.out' });
      gsap.from('[data-field]', { autoAlpha: 0, x: -14, stagger: 0.08, delay: 0.25 });
    },
    { scope }
  );

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api('/games', { method: 'POST', body: form });
      session.set(res.code, { code: res.code, token: res.token, playerId: res.playerId, nick: res.nick });
      vibrate(HAPTIC.ok);
      navigate(`/play/${res.code}`, { replace: true });
    } catch (err) {
      toast(err.message, 'error');
      gsap.fromTo('[data-slip]', { x: -10 }, { x: 0, duration: 0.5, ease: 'elastic.out(1,0.3)' });
      setBusy(false);
    }
  };

  return (
    <div ref={scope} className="room min-h-dvh px-4 py-8 safe-top safe-bottom flex flex-col justify-center">
      <div className="relative z-10 w-full max-w-sm mx-auto">
        <Link to="/" className="kicker text-cream/45 inline-flex items-center gap-1.5 mb-4">
          <Icon name="back" size={14} /> Wróć
        </Link>
        <form data-slip onSubmit={submit} className="relative bg-ink-soft frame px-5 pt-5 pb-6 rotate-[-0.4deg]">
          <div className="flex items-center gap-3">
            <GoatMark className="w-12" />
            <div>
              <div className="kicker text-cream/55">Nowa rodzina</div>
              <h1 className="font-display text-3xl leading-none text-cream">Stwórz grę</h1>
            </div>
          </div>
          <div className="paper mt-4 px-4 pt-3 pb-4 space-y-4">
            <div data-field>
              <Input label="Nazwa gry" value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} />
            </div>
            <div data-field>
              <Input label="Hasło do gry (podasz je graczom)" value={form.password} onChange={(e) => set({ password: e.target.value })} autoComplete="off" required minLength={3} maxLength={40} />
            </div>
            <div data-field>
              <Input label="Twój pseudonim" value={form.nick} onChange={(e) => set({ nick: e.target.value })} maxLength={20} autoComplete="nickname" placeholder="np. Don Kozioł" required />
            </div>
            <div data-field>
              <span className="font-cond uppercase tracking-widest text-xs text-ink/70">Liczba mafiozów</span>
              <div className="flex items-center gap-3 mt-1">
                <Button type="button" variant="cream" className="!px-4" onClick={() => set({ mafiaCount: Math.max(1, form.mafiaCount - 1) })}>
                  −
                </Button>
                <span className="font-display text-4xl w-12 text-center text-ink">{form.mafiaCount}</span>
                <Button type="button" variant="cream" className="!px-4" onClick={() => set({ mafiaCount: Math.min(10, form.mafiaCount + 1) })}>
                  +
                </Button>
              </div>
            </div>
            <label data-field className="flex items-center gap-3 text-ink">
              <input type="checkbox" className="w-5 h-5 accent-blood" checked={form.revealRoles} onChange={(e) => set({ revealRoles: e.target.checked })} />
              <span className="text-sm">Ujawniaj rolę gracza po jego eliminacji</span>
            </label>
            <label data-field className="flex items-center gap-3 text-ink">
              <input type="checkbox" className="w-5 h-5 accent-blood" checked={form.autopilot} onChange={(e) => set({ autopilot: e.target.checked })} />
              <span className="text-sm">Autopilot – fazy i mini-gry przełączają się same</span>
            </label>
          </div>
          <Button type="submit" className="w-full mt-5 text-base" busy={busy} disabled={form.nick.trim().length < 2 || form.password.trim().length < 3} icon="crown">
            Stwórz grę
          </Button>
          <p className="text-center font-mono text-[11px] text-cream/35 mt-4">
            Zostaniesz hostem – link i hasło dla graczy znajdziesz w poczekalni.
          </p>
          <p className="text-center font-mono text-[11px] text-cream/55 mt-2">
            <a href="/prywatnosc" target="_blank" rel="noreferrer" className="underline underline-offset-2">
              Polityka prywatności
            </a>
          </p>
        </form>
      </div>
    </div>
  );
}
