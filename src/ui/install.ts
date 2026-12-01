// "Install as app": Chrome/Android hand us a prompt to show on demand; iPhone has none, so we explain the steps.
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallPrompt | null = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // keep it for our menu item instead of the browser's mini bar
  deferred = e as InstallPrompt;
});
addEventListener('appinstalled', () => { deferred = null; });

const installed = () =>
  matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** Worth offering: on a phone or tablet not already running as the installed app, or wherever the browser offers it. */
export const canOfferInstall = () => !installed() && (deferred !== null || matchMedia('(pointer: coarse)').matches);

/** Shows the browser's install dialog; otherwise returns the steps to do it by hand. */
export async function install(): Promise<string | null> {
  if (deferred) {
    const p = deferred;
    deferred = null; // a prompt can only be shown once
    await p.prompt();
    return null;
  }
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent)))
    return 'En Safari: botón Compartir y después "Agregar a inicio"';
  return 'Desde el menú del navegador: "Instalar app" o "Agregar a pantalla principal"';
}

// Offline after the first visit: the service worker keeps a copy of the game (public/sw.js). Only in the published build.
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined));
