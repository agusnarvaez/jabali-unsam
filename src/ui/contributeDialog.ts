import { cleanGithub, getAccessRequest, requestAccess } from '../firebase/contributors';
import { openAuth } from './authDialog';
import { busy } from './busy';

const dialog = document.querySelector<HTMLDialogElement>('#contribute')!;
const form = document.querySelector<HTMLFormElement>('#contribute-form')!;
const msg = document.querySelector<HTMLParagraphElement>('#contribute-msg')!;
const input = form.elements.namedItem('github') as HTMLInputElement;
const send = document.querySelector<HTMLButtonElement>('#contribute-send')!;
let uid = '';

function say(text: string, error = false) {
  msg.textContent = text;
  msg.classList.toggle('error', error);
}

/** SUMÁ CÓDIGO O ARTE: login first (one request per player), then the GitHub username for the repo invitation. */
export async function openContribute() {
  const p = await openAuth();
  if (!p) return;
  uid = p.uid;
  say('');
  if (!dialog.open) dialog.showModal();
  const github = await getAccessRequest(uid).catch(() => null);
  if (github) {
    input.value = github;
    say(`Ya pediste acceso como @${github}. Si te equivocaste, corregilo y mandalo de nuevo.`);
  }
}

form.onsubmit = async (e) => {
  e.preventDefault();
  send.disabled = true;
  try {
    input.value = cleanGithub(input.value);
    await busy(send, () => requestAccess(uid, input.value));
    say('¡Listo! Cuando te invitemos te llega un mail de GitHub para aceptar.');
  } catch (err) {
    const denied = (err as { code?: string }).code === 'permission-denied';
    say(denied ? 'No pudimos guardar el pedido, probá más tarde' : (err as Error).message || 'Algo falló, probá de nuevo', true);
  } finally {
    send.disabled = false;
  }
};
document.querySelector<HTMLButtonElement>('#contribute-close')!.onclick = () => dialog.close();
