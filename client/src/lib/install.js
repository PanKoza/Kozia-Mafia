import { useSyncExternalStore } from 'react';
import { flags } from './storage.js';

const DAY = 24 * 60 * 60 * 1000;
const SNOOZE_KEY = 'install-snooze-until';

const ua = navigator.userAgent;
const isAndroid = /Android/i.test(ua);
const isIPhone = /iPhone|iPod/.test(ua);
// iPadOS introduces itself as a Mac – touch points give it away.
const isIPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);

const isStandalone = () => navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;

function detectIos() {
  if (!isIPhone && !isIPad) return null;
  // Browsers embedded in other apps have no "add to home screen" at all.
  if (/FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|TikTok|musical_ly|BytedanceWebview|Snapchat|LinkedInApp/i.test(ua) || !/Safari\//.test(ua)) return 'ios-inapp';
  if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|Brave/i.test(ua)) return 'ios-other';
  // Since Safari 26 the iPhone share button sits inside the "•••" menu by default.
  const version = Number(ua.match(/Version\/(\d+)/)?.[1] || 0);
  return isIPhone && version >= 26 ? 'ios-safari-menu' : 'ios-safari';
}

const iosMode = detectIos();
let promptEvent = null;
let installed = isStandalone();
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

// Chrome fires this once, possibly before React mounts – so listen from module load.
if (isAndroid) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // our own popup replaces Chrome's bar
    promptEvent = e;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    installed = true;
    notify();
  });
}

const getMode = () => {
  if (installed) return null;
  if (promptEvent) return 'android';
  return iosMode;
};

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** null (installed / can't install) | android | ios-safari | ios-safari-menu | ios-other | ios-inapp */
export const useInstallMode = () => useSyncExternalStore(subscribe, getMode);

/** Opens the system install dialog (call from a user gesture). Resolves to true when accepted. */
export async function promptInstall() {
  const e = promptEvent;
  if (!e) return false;
  await e.prompt();
  const { outcome } = await e.userChoice;
  promptEvent = null; // an event can be used only once
  notify();
  return outcome === 'accepted';
}

export const installSnoozed = () => Date.now() < Number(flags.get(SNOOZE_KEY) || 0);
export const snoozeInstall = (days) => flags.set(SNOOZE_KEY, Date.now() + days * DAY);
