/* global __ADSENSE_CLIENT__, __ADS_TEST__ */
import { useSyncExternalStore } from 'react';
import { flags } from './storage.js';

export const ADSENSE_CLIENT = typeof __ADSENSE_CLIENT__ !== 'undefined' ? __ADSENSE_CLIENT__ : '';
export const ADS_TEST = typeof __ADS_TEST__ !== 'undefined' && __ADS_TEST__;
export const adsEnabled = !!ADSENSE_CLIENT || ADS_TEST;

const KEY = 'consent';
const VERSION = 2; // raise after a material change of purposes, partners or wording → everyone is asked again
const MAX_AGE = 180 * 24 * 60 * 60 * 1000; // both answers expire after 6 months

// The answer also lives in memory, so blocked storage doesn't bring the popup back on every screen.
let record = flags.get(KEY) || null;
let reopened = false;
const listeners = new Set();
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const notify = () => listeners.forEach((fn) => fn());

/** null = not asked yet | 'necessary' | 'all'. Answers given while ads were off don't count as consent to ads. */
export function getConsent() {
  if (record?.v !== VERSION || Date.now() - record.at > MAX_AGE) return null;
  if (!adsEnabled) return 'necessary';
  if (typeof record.ads !== 'boolean') return null;
  return record.ads ? 'all' : 'necessary';
}
export const useConsent = () => useSyncExternalStore(subscribe, getConsent);
export const useConsentReopened = () => useSyncExternalStore(subscribe, () => reopened);

/** Removes the first-party cookies Google's ad scripts set on our domain. */
function clearAdCookies() {
  const parts = window.location.hostname.split('.');
  const domains = ['', ...parts.map((_, i) => `; domain=.${parts.slice(i).join('.')}`)];
  for (const name of ['__gads', '__gpi', '__gpi_optout', '__eoi', 'FCCDCF', 'FCNEC'])
    for (const d of domains) document.cookie = `${name}=; max-age=0; path=/${d}`;
}

export function saveConsent(ads) {
  const withdrawn = getConsent() === 'all' && !ads;
  record = { v: VERSION, at: Date.now(), ...(adsEnabled ? { ads } : {}) };
  flags.set(KEY, record);
  reopened = false;
  if (!ads) clearAdCookies();
  notify();
  // An ad script that is already running can only be removed by a fresh page load.
  if (withdrawn && document.querySelector('script[src*="googlesyndication"]')) window.location.reload();
}

export function reopenConsent() {
  reopened = true;
  notify();
}
