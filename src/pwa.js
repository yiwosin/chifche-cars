// Installable app (PWA): registers the service worker and keeps the browser's install prompt for later.
import { tg, isStandalone } from './lib.js';

let deferred = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export function initPwa() {
  if (tg) return; // Inside Telegram the Mini App is the app.
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener('appinstalled', () => { deferred = null; emit(); });
}

export const onInstallChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

const ua = () => navigator.userAgent || '';
export const isIos = () => /iphone|ipad|ipod/i.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// 'prompt': Android/desktop Chrome or Edge can install with one tap.
// 'ios': iPhone/iPad, installed from Safari's Share menu.
// 'manual': another browser; use its menu.  null: already installed or inside Telegram.
export function installMode() {
  if (tg || isStandalone()) return null;
  if (deferred) return 'prompt';
  if (isIos()) return 'ios';
  return 'manual';
}

export async function promptInstall() {
  if (!deferred) return false;
  deferred.prompt();
  const r = await deferred.userChoice.catch(() => null);
  deferred = null; emit();
  return r?.outcome === 'accepted';
}
