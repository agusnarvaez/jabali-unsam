import { busy } from './busy';
import { claimNickname, getPlayer, loginEmail, loginGoogle, resetPassword, onPlayer, sessionKnown, type Player } from '../firebase/player';

const dialog = document.querySelector<HTMLDialogElement>('#auth')!;
const form = document.querySelector<HTMLFormElement>('#auth-form')!;
const errorEl = document.querySelector<HTMLParagraphElement>('#auth-error')!;
const button = (id: string) => document.querySelector<HTMLButtonElement>(id)!;
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Email o contraseña incorrectos',
  'auth/email-already-in-use': 'Ese email ya tiene cuenta: usá Entrar',
  'auth/weak-password': 'La contraseña necesita al menos 6 caracteres',
  'auth/invalid-email': 'El email no es válido',
  'auth/missing-password': 'Falta la contraseña',
  'auth/popup-closed-by-user': 'Se cerró la ventana de Google',
  'auth/too-many-requests': 'Demasiados intentos, probá en un rato',
};
function message(e: unknown) {
  const code = (e as { code?: string }).code;
  return (code && MESSAGES[code]) || (e as Error).message || 'Algo falló, probá de nuevo';
}

function showStep(step: 'login' | 'nickname') {
  form.querySelectorAll<HTMLElement>('[data-step]').forEach((s) => (s.hidden = s.dataset.step !== step));
  document.querySelector('#auth-title')!.textContent = step === 'login' ? 'Ingresá' : 'Tu apodo';
  errorEl.textContent = '';
}

let resolveOpen: ((p: Player | null) => void) | null = null;

/** Opens login (and the nickname step if missing). Resolves with a player that has a nickname, or null if closed. */
export function openAuth(): Promise<Player | null> {
  return (opening ??= open().finally(() => { opening = null; })); // tapped twice while it opens
}
let opening: Promise<Player | null> | null = null;

async function open(): Promise<Player | null> {
  // Right after the game loads it may not be known yet that they had signed in; not forever, though.
  await Promise.race([sessionKnown, new Promise((r) => setTimeout(r, 3000))]);
  const p = getPlayer();
  if (p?.nickname) return p;
  showStep(p ? 'nickname' : 'login');
  dialog.showModal();
  return new Promise((res) => (resolveOpen = res));
}

// Their session turned up late, with the dialog already open: nothing to ask.
onPlayer((p) => { if (p?.nickname && dialog.open) finish(p); });

function finish(p: Player | null) {
  if (dialog.open) dialog.close();
  resolveOpen?.(p);
  resolveOpen = null;
}

async function run(action: () => Promise<unknown>, button?: EventTarget | null) {
  errorEl.textContent = '';
  const buttons = form.querySelectorAll('button');
  buttons.forEach((b) => (b.disabled = true));
  try {
    await busy(button, action);
    const p = getPlayer();
    if (p?.nickname) finish(p);
    else if (p) showStep('nickname');
  } catch (e) {
    errorEl.textContent = message(e);
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}

const credentials = () => [field('email').value.trim(), field('password').value] as const;
button('#auth-google').onclick = (e) => run(loginGoogle, e.currentTarget);
button('#auth-login').onclick = (e) => run(() => loginEmail(...credentials(), false), e.currentTarget);
button('#auth-register').onclick = (e) => run(() => loginEmail(...credentials(), true), e.currentTarget);
button('#auth-nick').onclick = (e) => run(() => claimNickname(field('nickname').value.trim()), e.currentTarget);
button('#auth-reset').onclick = (e) =>
  run(async () => {
    await resetPassword(field('email').value.trim());
    errorEl.textContent = 'Te mandamos un mail para cambiarla';
  }, e.currentTarget);
button('#auth-close').onclick = () => finish(null);
dialog.addEventListener('cancel', () => finish(null));
