import { deleteProfile, getProfile, linkAccount, listAliases, saveProfile, unlink } from '../firebase/accounts';
import { auth } from '../firebase/app';
import { getPlayer, logout } from '../firebase/player';
import { ROLES, SCHOOLS, careersOf, isUnsamEmail, type Profile, type School, type UnsamRole } from '../logic/unsam';
import { awardForBest, getWardrobe, wearSkin, type Wardrobe } from '../firebase/skins';
import { SKINS } from '../logic/skins';
import { bananaFor, dyeFor, type Cloth } from '../logic/uniform';
import { wearBanana } from '../scenes/banana';
import { iconMask } from '../scenes/icons';
import { paintDyed } from '../scenes/uniform';
import { busy } from './busy';

const dialog = document.querySelector<HTMLDialogElement>('#account')!;
const form = document.querySelector<HTMLFormElement>('#account-form')!;
const $ = <T extends HTMLElement>(id: string) => document.querySelector<T>(id)!;
const select = (name: string) => form.elements.namedItem(name) as HTMLSelectElement;
const input = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
const msg = $<HTMLParagraphElement>('#account-msg');
const columns = $('#account .cols');
const thisYear = new Date().getFullYear();

select('role').append(...Object.entries(ROLES).map(([value, label]) => new Option(label, value)));
select('school').append(...Object.entries(SCHOOLS).map(([value, label]) => new Option(label, value)));
input('year').max = String(thisYear);

/** The career list follows the school. Keeps the chosen career if the new school has it too; otherwise they must choose. */
function fillCareers(career?: string) {
  const options = careersOf(select('school').value as School);
  select('career').replaceChildren(...Object.entries(options).map(([value, label]) => new Option(label, value)));
  const known = !!career && career in options;
  if (!known) select('career').prepend(new Option('Elegí tu carrera', ''));
  select('career').value = known ? career : '';
}

// The uniform the guard wears, or would wear with the school being chosen.
const uniform = document.querySelector<HTMLCanvasElement>('#account-uniform canvas')!.getContext('2d', { willReadFrequently: true })!;
const [torso, head] = ['guardia-frente-3', 'guardia-frente-1'].map((name) => Object.assign(new Image(), { src: `/assets/${name}.webp` }));
let shown = 0;
async function showUniform(school: School | undefined, text: string, skin?: string) {
  document.querySelector('#account-uniform figcaption')!.textContent = text;
  const turn = ++shown; // the images load once; only the last choice gets drawn
  try { await Promise.all([torso.decode(), head.decode()]); } catch { return; } // offline before they were ever loaded
  if (turn !== shown) return;
  drawGuard(uniform, dyeFor({ school, skin }), bananaFor({ skin }));
}
/** The guard, as big as the canvas (96 x 136 scaled). */
function drawGuard(canvas: CanvasRenderingContext2D, cloth: Cloth | undefined, banana = false) {
  const down = banana ? 24 : 0; // room for it above the head
  const k = canvas.canvas.width / 96;
  paintDyed(canvas, cloth, (ctx) => {
    const draw = (img: HTMLImageElement, w: number, y: number) => ctx.drawImage(img, ((96 - w) / 2) * k, y * k, w * k, ((w * img.height) / img.width) * k);
    draw(torso, 62, 58 + down);
    draw(head, 66, 4 + down);
  });
  if (!banana) return;
  // ponytail: erasing the cap assumes nothing is behind it; true for head over torso.
  canvas.save();
  canvas.setTransform((66 / head.width) * k, 0, 0, (66 / head.width) * k, 15 * k, (4 + down) * k);
  wearBanana(canvas, 'guardia-frente-1');
  canvas.restore();
}

/** The uniforms: their own (school or account) first, then the ones to win. */
async function showSkins(w: Wardrobe) {
  const own = { name: 'El tuyo', how: '', cloth: dyeFor({ school: getPlayer()!.school }) };
  try { await Promise.all([torso.decode(), head.decode()]); } catch { /* names only */ }
  document.querySelector('#account-skins')!.replaceChildren(...[['', own] as const, ...Object.entries(SKINS)].map(([id, skin]) => {
    const has = !id || w.won.includes(id);
    const b = Object.assign(document.createElement('button'), { type: 'button' });
    b.classList.toggle('locked', !has);
    b.dataset.icon = has ? 'user' : 'key';
    b.style.setProperty('--icon', iconMask(has ? 'user' : 'key'));
    b.setAttribute('aria-pressed', String(has && w.chosen === id));
    const canvas = Object.assign(document.createElement('canvas'), { width: 48, height: 68 });
    if (torso.complete && torso.naturalWidth) drawGuard(canvas.getContext('2d', { willReadFrequently: true })!, skin.cloth, 'banana' in skin && skin.banana);
    b.append(canvas, has ? skin.name : skin.how);
    b.onclick = has ? (e) => run(async () => { await wearSkin(getPlayer()!, id); say('Listo: en la próxima partida jugás con ese uniforme.'); }, e.currentTarget)
      : () => say(`${skin.name}: ${skin.how.toLowerCase()}.`);
    return b;
  }));
}
select('school').onchange = () => {
  fillCareers(select('career').value);
  const school = select('school').value as School;
  void showUniform(school, school === getPlayer()?.school ? 'Este es tu uniforme.' : 'Guardá el perfil para jugar con este uniforme.');
};

function say(text: string, kind: 'error' | 'loading' | '' = '') {
  msg.textContent = text;
  msg.classList.toggle('error', kind === 'error');
  msg.classList.toggle('loading', kind === 'loading');
}

/** The UNSAM account that vouches for the profile: the one signed in now, or a linked one (validProfile in the rules). */
let via: string | null = null;

function quitButton(onclick: (e: MouseEvent) => void) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Quitar', onclick });
  b.dataset.icon = 'close';
  b.style.setProperty('--icon', iconMask('close'));
  return b;
}

async function refresh() {
  const p = getPlayer()!;
  $('#account-who').textContent = `Jugás como ${p.nickname}.`;
  const [aliases, profile, wardrobe] = await Promise.all([listAliases(p.uid), getProfile(p.uid), getWardrobe(p.uid)]);
  void showSkins(wardrobe);
  const me = auth!.currentUser!;
  via = isUnsamEmail(me.email) ? me.uid : (aliases.find((a) => a.unsam)?.uid ?? null);

  $('#account-aliases').replaceChildren(...aliases.map((a) => {
    const li = Object.assign(document.createElement('li'), { textContent: a.unsam ? 'Cuenta UNSAM' : 'Otra cuenta de Google' });
    if (a.uid === me.uid) { // removing it would leave them signed in as nobody
      li.textContent += ' (la que estás usando)';
      return li;
    }
    li.append(quitButton((e) => run(async () => { await unlink(a.uid); say('Listo: esa cuenta ya no entra como vos.'); }, e.currentTarget)));
    return li;
  }));

  $('#account-unsam-hint').textContent = via
    ? 'Tu cuenta UNSAM está verificada. Contanos quién sos en la universidad.'
    : 'Para completarlo, vinculá tu cuenta de Google de la UNSAM (@unsam.edu.ar o @estudiantes.unsam.edu.ar).';
  $('#account-profile').hidden = !via;
  select('role').value = profile?.role ?? 'estudiante';
  select('school').value = profile?.school ?? 'ECyT';
  fillCareers(profile?.career);
  input('year').value = String(profile?.year ?? thisYear);
  $('#account-delete').hidden = !profile;
  void (profile
    ? showUniform(profile.school, 'Este es tu uniforme.', wardrobe.chosen)
    : showUniform(undefined, via ? 'Elegí tu escuela para ver su uniforme.' : 'Este es tu uniforme. Con el perfil UNSAM jugás con el de tu escuela.', wardrobe.chosen));
}

async function run(action: () => Promise<unknown>, button?: EventTarget | null) {
  const buttons = form.querySelectorAll('button');
  buttons.forEach((b) => (b.disabled = true));
  try {
    await busy(button, async () => { await action(); await refresh(); });
  } catch (err) {
    const code = (err as { code?: string }).code;
    say(code === 'auth/popup-closed-by-user' ? 'Se cerró la ventana de Google'
      : code === 'permission-denied' ? 'No se pudo guardar, probá de nuevo' : (err as Error).message || 'Algo falló', 'error');
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}

/** MI CUENTA: linked accounts, the UNSAM profile and SALIR. */
export function openAccount() {
  if (dialog.open) return;
  say('Cargando tu cuenta...', 'loading');
  columns.hidden = true; // nothing to fill in until it is known what they had
  dialog.showModal();
  void awardForBest(getPlayer()!).catch(() => undefined).then(refresh).then(() => {
    columns.hidden = false;
    say('');
  }, () => say('No se pudo cargar tu cuenta. Cerrá y probá de nuevo.', 'error'));
}

$('#account-link').onclick = (e) => run(async () => {
  say('Esperando a Google...', 'loading');
  await linkAccount();
  say('¡Vinculada! Ya podés entrar con esa cuenta.');
}, e.currentTarget);
$('#account-save').onclick = (e) => run(async () => {
  say('');
  const year = Number(input('year').value);
  if (!Number.isInteger(year) || year < 1960 || year > thisYear) throw new Error('Revisá el año de ingreso');
  if (!select('career').value) throw new Error('Elegí tu carrera');
  const profile: Profile = {
    role: select('role').value as UnsamRole, school: select('school').value as School,
    career: select('career').value, year, via: via!,
  };
  await saveProfile(getPlayer()!.uid, profile);
  say('Perfil guardado.');
}, e.currentTarget);
$('#account-delete').onclick = (e) => run(async () => {
  say('');
  await deleteProfile(getPlayer()!.uid);
  say('Perfil borrado.');
}, e.currentTarget);
$('#account-logout').onclick = () => { dialog.close(); void logout(); };
$('#account-close').onclick = () => dialog.close();
