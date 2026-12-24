import { ADSENSE_CLIENT as CLIENT, ADS_TEST as TEST, getConsent } from './consent.js';

// Google "Ad Placement API" (AdSense H5 Games Ads). Everything here fails open:
// no config, ad blocker, no fill or a slow network must never stop anyone from entering the game.
const READY_TIMEOUT = 2500; // how long a tap may wait for the ad script
const START_TIMEOUT = 4000; // how long we wait for an ad to appear or be declined

const push = (o) => (window.adsbygoogle = window.adsbygoogle || []).push(o);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let ready = null;

/** Loads the ad script and preloads an ad. Does nothing without consent. Safe to call many times; resolves to true once usable. */
export function loadAds() {
  if (getConsent() !== 'all') return Promise.resolve(false);
  ready ??= new Promise((resolve) => {
    const s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT || 'ca-pub-0000000000000000'}`;
    if (TEST) s.dataset.adbreakTest = 'on';
    s.onerror = () => resolve(false);
    push({ preloadAdBreaks: 'on', sound: 'off', onReady: () => resolve(true) });
    document.head.appendChild(s);
  });
  return ready;
}

/** Shows a full-screen ad if one is available. Call from a tap. Always resolves, never rejects. */
export async function showStartAd() {
  try {
    // Not ready → skip instead of queueing, otherwise the ad could pop up later over the secret role.
    if (!(await Promise.race([loadAds(), wait(READY_TIMEOUT).then(() => false)]))) return;
    await new Promise((resolve) => {
      const giveUp = setTimeout(resolve, START_TIMEOUT);
      push({
        type: 'start',
        name: 'game-start',
        beforeAd: () => clearTimeout(giveUp), // ad on screen – now wait until it is closed
        afterAd: resolve,
        adBreakDone: resolve,
      });
    });
  } catch (e) {
    console.warn('Ad skipped', e);
  }
}

/**
 * Google's certified consent popup (AdSense → Privacy & messaging) shows by itself when the ad script loads.
 * This reopens it so the choice can be changed. Resolves to false when Google's script can't be loaded.
 */
export async function openConsentSettings() {
  // FCCDCF = Google's record of an earlier choice. Without it, loading the script already shows the popup.
  const chosen = document.cookie.includes('FCCDCF=');
  const failed = await Promise.race([loadAds().then((ok) => !ok), wait(START_TIMEOUT).then(() => false)]);
  if (failed) return false;
  if (chosen) {
    const fc = (window.googlefc = window.googlefc || {});
    fc.callbackQueue = fc.callbackQueue || [];
    fc.callbackQueue.push({ CONSENT_DATA_READY: () => window.googlefc.showRevocationMessage() });
  }
  return true;
}
