// Admin panel (admin.html): players, ranking, activity, access requests and mods. Hiding things here is only
// cosmetic: firestore.rules decide who reads and deletes what (roles/{uid}, see README "Roles y estadísticas").
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection, deleteDoc, doc, documentId, getCountFromServer, getDoc, getDocs, limit, orderBy, query, setDoc,
  startAfter, where, writeBatch, type QueryDocumentSnapshot, type WriteBatch,
} from 'firebase/firestore';
import { auth, db, firebaseEnabled } from '../firebase/app';
import { loginGoogle, logout, playerUid } from '../firebase/player';
import { ROLES, SCHOOLS, careerLabel, type Profile } from '../logic/unsam';
import { statsDay, topScores } from '../firebase/scores';
import { iconMask, type Icon } from '../scenes/icons';
import { busy } from '../ui/busy';

type Role = 'admin' | 'mod';
type Child = Node | string | number;
const view = document.querySelector<HTMLElement>('#view')!;
const tabs = document.querySelector<HTMLElement>('#tabs')!;
const who = document.querySelector<HTMLElement>('#who')!;
const logoutBtn = document.querySelector<HTMLButtonElement>('#logout')!;
const PAGE = 50;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: Child[]) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.map((k) => (k instanceof Node ? k : String(k))));
  return e;
}
function button(label: string, icon: Icon, onclick: () => unknown, className = '') {
  const b = el('button', { className, type: 'button' }, label);
  b.dataset.icon = icon;
  b.style.setProperty('--icon', iconMask(icon));
  b.onclick = async () => {
    b.disabled = true;
    try { await busy(b, async () => onclick()); } catch (err) { alert(`No se pudo: ${(err as Error).message}`); } finally { b.disabled = false; }
  };
  return b;
}
function table(head: string[], rows: Child[][]) {
  return el('div', { className: 'scroll' }, el('table', {},
    el('thead', {}, el('tr', {}, ...head.map((h) => el('th', {}, h)))),
    el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c) => (c instanceof HTMLTableCellElement ? c : el('td', {}, c))))))));
}
const actions = (...b: HTMLButtonElement[]) => el('td', { className: 'actions' }, ...b);
const date = (t?: { toDate(): Date }) => (t ? t.toDate().toLocaleDateString('es-AR') : '-');
const count = async (c: string) => (await getCountFromServer(collection(db!, c))).data().count;

/** Two steps before something that can't be undone: type ELIMINAR, then confirm. Closing it any other way is a no. */
function confirmDelete(title: string, detail: string, action: string) {
  return new Promise<boolean>((resolve) => {
    let sure = false;
    const dialog = Object.assign(document.createElement('dialog'), { className: 'confirm' });
    const cancel = button('Cancelar', 'back', () => dialog.close());
    const input = Object.assign(document.createElement('input'), { autocomplete: 'off', spellcheck: false });
    const typed = () => input.value.trim() === 'ELIMINAR';
    const next = button('Continuar', 'play', () => second());
    const second = () => {
      if (!typed()) return;
      dialog.replaceChildren(el('h2', {}, '¿Seguro?'), el('p', {}, `${title} ${detail}`), el('p', { className: 'error' }, 'Esto no se puede deshacer.'),
        el('div', { className: 'row' }, cancel, button(action, 'close', () => { sure = true; dialog.close(); }, 'danger')));
      cancel.focus(); // so that Enter pressed twice doesn't delete
    };
    next.disabled = true;
    input.oninput = () => { next.disabled = !typed(); };
    input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); second(); } };
    dialog.append(el('h2', {}, title), el('p', {}, detail), el('label', {}, 'Para seguir, escribí ELIMINAR', input), el('div', { className: 'row' }, cancel, next));
    dialog.onclose = () => {
      dialog.remove();
      resolve(sure);
    };
    document.body.append(dialog);
    dialog.showModal();
    input.focus();
  });
}

// Moderation, shared by Jugadores and Ranking.
/** The best run and today's in the daily challenge. */
function deleteScores(b: WriteBatch, uid: string) {
  b.delete(doc(db!, 'scores', uid));
  b.delete(doc(db!, 'daily', statsDay(), 'scores', uid));
}
async function deleteScore(uid: string, nick: string) {
  if (!await confirmDelete(`Borrar el puntaje de ${nick}.`, 'Se borra su récord y su puntaje de hoy en el desafío.', 'Borrar')) return false;
  const b = writeBatch(db!);
  deleteScores(b, uid);
  await b.commit();
  return true;
}
async function resetNickname(uid: string, nick: string) {
  if (!await confirmDelete(`Resetear el apodo ${nick}.`, 'Se borran también su récord y su puntaje de hoy en el desafío. Elige otro apodo al volver a entrar.', 'Resetear')) return false;
  const b = writeBatch(db!);
  b.delete(doc(db!, 'users', uid));
  b.delete(doc(db!, 'nicknames', nick.toLowerCase()));
  deleteScores(b, uid);
  await b.commit();
  return true;
}
const modButtons = (uid: string, nick: string, refresh: () => unknown) => actions(
  button('Borrar puntaje', 'close', async () => (await deleteScore(uid, nick)) && refresh(), 'danger'),
  button('Resetear apodo', 'retry', async () => (await resetNickname(uid, nick)) && refresh(), 'danger'),
);

interface Contact { player: string; email: string; name: string; verified: boolean }
/** Who is behind each player, by player: more than one account if they linked another. Only for the admin. */
async function contactsOf(uids: string[]) {
  const of = new Map<string, Contact[]>();
  if (role !== 'admin') return of;
  for (let i = 0; i < uids.length; i += 30) { // Firestore's limit for `in`
    const snap = await getDocs(query(collection(db!, 'contacts'), where('player', 'in', uids.slice(i, i + 30))));
    snap.docs.map((d) => d.data() as Contact).forEach((c) => of.set(c.player, [...(of.get(c.player) ?? []), c]));
  }
  return of;
}
const lines = (texts: string[]) => el('td', {}, ...(texts.length ? texts : ['-']).map((t) => el('div', {}, t)));

async function players(): Promise<Child[]> {
  const [users, scored] = await Promise.all([count('users'), count('scores')]);
  const body = el('div');
  let last: QueryDocumentSnapshot | undefined;
  const more = button('Ver más', 'download', () => page());
  const rows: Child[][] = [];
  async function page() {
    const snap = await getDocs(query(collection(db!, 'users'), orderBy('createdAt', 'desc'), ...(last ? [startAfter(last)] : []), limit(PAGE)));
    last = snap.docs.at(-1);
    // ponytail: one read per row for the score; a batched `in` query if the page grows
    const [contacts, scores] = await Promise.all([contactsOf(snap.docs.map((d) => d.id)), Promise.all(snap.docs.map((d) => getDoc(doc(db!, 'scores', d.id))))]);
    snap.docs.forEach((d, i) => {
      const s = scores[i].data(), nick = d.data().nickname as string;
      const who = contacts.get(d.id) ?? [];
      const personal = role === 'admin' ? [lines([...new Set(who.map((c) => c.name).filter(Boolean))]), lines(who.map((c) => c.email + (c.verified ? '' : ' (sin verificar)')))] : [];
      rows.push([nick, ...personal, date(d.data().createdAt), s?.best ?? '-', s?.level ?? '-', date(s?.updatedAt), modButtons(d.id, nick, () => render('jugadores'))]);
    });
    body.replaceChildren(table(['Apodo', ...(role === 'admin' ? ['Nombre', 'Mail'] : []), 'Alta', 'Récord', 'Nivel', 'Fecha récord', ''], rows));
    more.hidden = snap.size < PAGE;
  }
  await page();
  return [el('p', {}, `${users} jugadores con apodo, ${scored} con puntaje guardado.`),
    ...(role === 'admin' ? [el('p', {}, 'El nombre y el mail aparecen cuando el jugador vuelve a abrir el juego con su cuenta.')] : []), body, more];
}

async function ranking(): Promise<Child[]> {
  const top = await topScores(PAGE);
  const refresh = async () => render('ranking');
  return [table(['#', 'Apodo', 'Puntaje', 'Nivel', ''], top.map((r, i) => [i + 1, r.nickname, r.best, r.level, modButtons(r.uid, r.nickname, refresh)]))];
}

async function activity(): Promise<Child[]> {
  const today = Number(statsDay()), from = String(today - 29);
  const snap = await getDocs(query(collection(db!, 'stats'), where(documentId(), '>=', from)));
  type Day = { guest?: number; member?: number; invite?: number; inviteTap?: number; inviteSaved?: number; share?: number; challenged?: number };
  const byDay = new Map(snap.docs.map((d) => [Number(d.id), d.data() as Day]));
  const max = Math.max(1, ...[...byDay.values()].map((d) => (d.guest ?? 0) + (d.member ?? 0)));
  const bar = (n: number, cls: string) => {
    const b = el('span', { className: `bar ${cls}` });
    b.style.width = `${(n / max) * 200}px`;
    return b;
  };
  const rows: Child[][] = [];
  for (let d = today; d > today - 30; d--) {
    const { guest = 0, member = 0, invite = 0, inviteTap = 0, inviteSaved = 0, share = 0, challenged = 0 } = byDay.get(d) ?? {};
    const day = new Date(d * 86_400_000 + 12 * 3600_000).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'numeric' });
    rows.push([day, guest, member, guest + member, el('td', {}, bar(guest, 'guest'), bar(member, '')), invite, inviteTap, inviteSaved, share, challenged]);
  }
  return [el('p', {}, 'Partidas terminadas por día (hora argentina). Barra clara: invitados; naranja: con cuenta. '
      + 'Invitación: cuántas veces un invitado vio "GUARDAR MI PUNTAJE" al perder, cuántas la tocó y cuántas terminó guardándolo. '
      + 'Desafíos: links de "DESAFIAR A UN AMIGO" mandados; Llegaron: visitas que entraron por uno.'),
    table(['Día', 'Invitados', 'Con cuenta', 'Total', '', 'Invitación', 'Tocada', 'Guardó', 'Desafíos', 'Llegaron'], rows)];
}

async function contributors(): Promise<Child[]> {
  const snap = await getDocs(query(collection(db!, 'contributors'), orderBy('createdAt', 'desc')));
  const users = snap.docs.map((d) => d.data().github as string);
  return [
    el('p', {}, 'Invitar al repo sigue en la terminal, con gh logueado como dueño. Sin usuarios, el script lista sólo los '
      + 'pedidos que todavía no están invitados; con usuarios, los invita.'),
    el('code', {}, 'node scripts/contributors.mjs'),
    el('code', {}, `node scripts/contributors.mjs ${users.join(' ')}`),
    table(['GitHub', 'Pedido'], snap.docs.map((d) => [
      el('a', { href: `https://github.com/${d.data().github}`, target: '_blank', rel: 'noopener' }, `@${d.data().github}`),
      date(d.data().createdAt),
    ])),
  ];
}

async function community(): Promise<Child[]> {
  const profiles = (await getDocs(collection(db!, 'profiles'))).docs.map((d) => d.data() as Profile);
  const tally = <K extends string>(key: (p: Profile) => K, names: Record<K, string>) => {
    const n = new Map<K, number>();
    profiles.forEach((p) => n.set(key(p), (n.get(key(p)) ?? 0) + 1));
    return table(['', 'Jugadores'], [...n].sort((a, b) => b[1] - a[1]).map(([k, c]) => [names[k] ?? k, c]));
  };
  return [el('p', {}, `${profiles.length} jugadores con perfil UNSAM verificado.`),
    el('h2', {}, 'Por rol'), tally((p) => p.role, ROLES), el('h2', {}, 'Por escuela'), tally((p) => p.school, SCHOOLS),
    el('h2', {}, 'Por carrera'), tally((p) => p.school + ' · ' + (careerLabel(p.school, p.career) ?? p.career), {} as Record<string, string>)];
}

async function mods(): Promise<Child[]> {
  const snap = await getDocs(collection(db!, 'roles'));
  const nicks = await Promise.all(snap.docs.map((d) => getDoc(doc(db!, 'users', d.id))));
  const refresh = () => render('mods');
  const input = Object.assign(document.createElement('input'), { placeholder: 'apodo', maxLength: 16 });
  const msg = el('p', { className: 'error' });
  const form = el('form', {}, input, button('Nombrar mod', 'userPlus', async () => {
    const nick = await getDoc(doc(db!, 'nicknames', input.value.trim().toLowerCase()));
    if (!nick.exists()) return void (msg.textContent = 'No hay nadie con ese apodo');
    await setDoc(doc(db!, 'roles', nick.data().uid as string), { role: 'mod' });
    await refresh();
  }, 'primary'));
  form.onsubmit = (e) => e.preventDefault();
  return [form, msg, table(['Apodo', 'Rol', ''], snap.docs.map((d, i) => [
    nicks[i].data()?.nickname ?? d.id, d.data().role,
    d.data().role === 'mod'
      ? actions(button('Quitar', 'close', async () => { await deleteDoc(doc(db!, 'roles', d.id)); await refresh(); }, 'danger'))
      : '',
  ]))];
}

// Mods see the first three; contributors (GitHub usernames) and mods are for the admin only.
const TABS: Record<string, { label: string; icon: Icon; adminOnly?: boolean; load: () => Promise<Child[]> }> = {
  jugadores: { label: 'Jugadores', icon: 'user', load: players },
  ranking: { label: 'Ranking', icon: 'trophy', load: ranking },
  actividad: { label: 'Actividad', icon: 'play', load: activity },
  comunidad: { label: 'Comunidad', icon: 'help', load: community },
  contribuir: { label: 'Contribuir', icon: 'code', adminOnly: true, load: contributors },
  mods: { label: 'Mods', icon: 'key', adminOnly: true, load: mods },
};
type Tab = keyof typeof TABS;

let role: Role | null = null;
async function render(tab: Tab) {
  tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  view.replaceChildren(el('p', { className: 'loading' }, 'Cargando...'));
  try {
    const kids = await TABS[tab].load();
    view.replaceChildren(el('h2', {}, TABS[tab].label), ...kids.map((k) => (k instanceof Node ? k : String(k))));
  } catch (err) {
    view.replaceChildren(el('p', { className: 'error' }, `No se pudo cargar: ${(err as Error).message}`));
  }
}

function signedOut(text = '') {
  role = null;
  tabs.hidden = logoutBtn.hidden = true;
  who.textContent = '';
  view.replaceChildren(...(text ? [el('p', { className: 'error' }, text)] : []), button('Entrar con Google', 'login', loginGoogle, 'primary'));
}

logoutBtn.style.setProperty('--icon', iconMask('logout'));
document.documentElement.style.setProperty('--icon-spin', iconMask('retry')); // busy buttons (style.css)
logoutBtn.onclick = () => logout();
if (!firebaseEnabled) view.replaceChildren(el('p', { className: 'error' }, 'Falta la config de Firebase (.env).'));
else onAuthStateChanged(auth!, async (user) => {
  if (!user) return signedOut();
  const r = await playerUid(user.uid).then((uid) => getDoc(doc(db!, 'roles', uid))).catch(() => null); // an alias counts as its player
  role = (r?.data()?.role as Role | undefined) ?? null;
  if (!role) return signedOut(`${user.email ?? 'Esta cuenta'} no tiene acceso al panel.`);
  who.textContent = `${user.email ?? ''} · ${role}`;
  logoutBtn.hidden = tabs.hidden = false;
  tabs.replaceChildren(...(Object.keys(TABS) as Tab[])
    .filter((k) => !TABS[k].adminOnly || role === 'admin')
    .map((k) => { const b = button(TABS[k].label, TABS[k].icon, () => render(k)); b.dataset.tab = k; return b; }));
  await render('jugadores');
});
