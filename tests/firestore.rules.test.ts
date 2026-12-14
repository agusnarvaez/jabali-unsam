import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, where, writeBatch, type Firestore,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const guest = () => env.unauthenticatedContext().firestore() as unknown as Firestore;

function claim(db: Firestore, uid: string, nickname: string) {
  const b = writeBatch(db);
  b.set(doc(db, 'nicknames', nickname.toLowerCase()), { uid });
  b.set(doc(db, 'users', uid), { nickname, createdAt: serverTimestamp() });
  return b.commit();
}
/** Gives `uid` a role, as the first admin is created by hand in the console. */
const seedRole = (uid: string, role: string) =>
  env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore() as unknown as Firestore, 'roles', uid), { role }));
const score = (best: number, level: number, nickname = 'Ana') => ({ nickname, best, level, updatedAt: serverTimestamp() });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-jabali',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

describe('nicknames', () => {
  it('lets a user claim a free nickname together with the profile', async () => {
    await assertSucceeds(claim(as('ana'), 'ana', 'Ana'));
  });
  it('rejects a taken nickname, any casing', async () => {
    await claim(as('ana'), 'ana', 'Ana');
    await assertFails(claim(as('bob'), 'bob', 'ANA'));
  });
  it('rejects invalid nicknames and a second nickname', async () => {
    await assertFails(claim(as('ana'), 'ana', 'a'));
    await assertFails(claim(as('ana'), 'ana', 'con espacio'));
    await assertFails(claim(as('ana'), 'ana', 'Ñandú')); // rules lower() is ASCII-only, so ASCII nicks only
    await claim(as('ana'), 'ana', 'Ana');
    await assertFails(claim(as('ana'), 'ana', 'Ana2'));
  });
  it('rejects claiming for somebody else', async () => {
    await assertFails(setDoc(doc(as('bob'), 'nicknames', 'x_x'), { uid: 'ana' }));
  });
});

describe('scores', () => {
  beforeEach(() => claim(as('ana'), 'ana', 'Ana'));

  it('anyone can read the ranking', async () => {
    await assertSucceeds(getDoc(doc(guest(), 'scores', 'ana')));
  });
  it('owner can save a plausible score', async () => {
    await assertSucceeds(setDoc(doc(as('ana'), 'scores', 'ana'), score(60, 2)));
  });
  it('rejects guests, other users and fake nicknames', async () => {
    await assertFails(setDoc(doc(guest(), 'scores', 'ana'), score(60, 2)));
    await assertFails(setDoc(doc(as('bob'), 'scores', 'ana'), score(60, 2)));
    await assertFails(setDoc(doc(as('ana'), 'scores', 'ana'), score(60, 2, 'Admin')));
  });
  it('rejects implausible scores', async () => {
    const db = as('ana');
    await assertFails(setDoc(doc(db, 'scores', 'ana'), score(999999999, 2)));
    await assertFails(setDoc(doc(db, 'scores', 'ana'), score(70, 2))); // not a multiple of 20
    await assertFails(setDoc(doc(db, 'scores', 'ana'), score(120, 1))); // too much for level 1 (cap 112)
    await assertFails(setDoc(doc(db, 'scores', 'ana'), { ...score(60, 2), cheat: true }));
  });
  it('rejects lowering the best and writing again within 10 s', async () => {
    const db = as('ana');
    await setDoc(doc(db, 'scores', 'ana'), score(100, 4));
    await assertFails(setDoc(doc(db, 'scores', 'ana'), score(40, 4)));
    await assertFails(setDoc(doc(db, 'scores', 'ana'), score(120, 4))); // too soon
  });
});

describe('contributors', () => {
  const request = (github: string) => ({ github, createdAt: serverTimestamp() });

  it('a player can ask for access, read it back and fix the username', async () => {
    const db = as('ana');
    await assertSucceeds(setDoc(doc(db, 'contributors', 'ana'), request('ana-dev')));
    await assertSucceeds(getDoc(doc(db, 'contributors', 'ana')));
    await assertSucceeds(setDoc(doc(db, 'contributors', 'ana'), request('AnaDev2')));
  });
  it('nobody else reads or writes the request', async () => {
    await setDoc(doc(as('ana'), 'contributors', 'ana'), request('ana-dev'));
    await assertFails(getDoc(doc(as('bob'), 'contributors', 'ana')));
    await assertFails(getDoc(doc(guest(), 'contributors', 'ana')));
    await assertFails(setDoc(doc(as('bob'), 'contributors', 'ana'), request('bob')));
    await assertFails(setDoc(doc(guest(), 'contributors', 'x'), request('x')));
  });
  it('rejects invalid GitHub usernames and extra fields', async () => {
    const db = as('ana');
    for (const bad of ['', '-ana', 'ana-', 'a--b', 'con espacio', 'ana_dev', 'a'.repeat(40)])
      await assertFails(setDoc(doc(db, 'contributors', 'ana'), request(bad)));
    await assertFails(setDoc(doc(db, 'contributors', 'ana'), { ...request('ana'), invited: true }));
  });
});

describe('roles', () => {
  beforeEach(async () => {
    await seedRole('jefa', 'admin');
    await seedRole('mod', 'mod');
  });

  it('nobody gives themselves a role', async () => {
    await assertFails(setDoc(doc(as('ana'), 'roles', 'ana'), { role: 'admin' }));
    await assertFails(setDoc(doc(as('ana'), 'roles', 'ana'), { role: 'mod' }));
    await assertFails(setDoc(doc(as('mod'), 'roles', 'ana'), { role: 'mod' })); // a mod does not name mods
  });
  it('the admin names and removes mods, never admins', async () => {
    const db = as('jefa');
    await assertSucceeds(setDoc(doc(db, 'roles', 'ana'), { role: 'mod' }));
    await assertSucceeds(getDocs(collection(db, 'roles')));
    await assertSucceeds(deleteDoc(doc(db, 'roles', 'ana')));
    await assertFails(setDoc(doc(db, 'roles', 'ana'), { role: 'admin' }));
    await assertFails(setDoc(doc(db, 'roles', 'ana'), { role: 'mod', extra: true }));
    await assertFails(setDoc(doc(db, 'roles', 'mod'), { role: 'admin' })); // no promoting either
    await assertFails(deleteDoc(doc(db, 'roles', 'jefa')));
  });
  it('a player reads only their own role', async () => {
    await assertSucceeds(getDoc(doc(as('mod'), 'roles', 'mod')));
    await assertFails(getDocs(collection(as('mod'), 'roles')));
    await assertFails(getDoc(doc(as('ana'), 'roles', 'jefa')));
  });
});

describe('skins', () => {
  const skins = (extra = {}) => ({ won: ['rayas', 'oro'], days: [20_000], chosen: 'oro', ...extra });
  const ref = (db: Firestore) => doc(db, 'skins', 'ana');

  it('a player keeps theirs', async () => {
    await assertSucceeds(setDoc(ref(as('ana')), skins()));
    await assertSucceeds(setDoc(ref(as('ana')), skins({ chosen: '' })));
    await assertSucceeds(getDoc(ref(as('ana'))));
    await assertSucceeds(deleteDoc(ref(as('ana'))));
  });
  it('rejects other players, and what the game does not write', async () => {
    await assertFails(setDoc(ref(as('bob')), skins()));
    await assertFails(setDoc(ref(guest()), skins()));
    for (const bad of [{ chosen: 'fuego' }, { won: ['inventado'], chosen: '' }, { won: 'oro' }, { days: [1, 2, 3, 4, 5, 6] }, { extra: 1 }, { chosen: 1 }])
      await assertFails(setDoc(ref(as('ana')), skins(bad)));
    await assertFails(getDoc(ref(as('bob'))));
  });
});

describe('contacts', () => {
  const account = (uid: string, email: string, name?: string) => env.authenticatedContext(uid, { email, email_verified: true, ...(name ? { name } : {}) } as never)
    .firestore() as unknown as Firestore;
  const ana = () => account('ana', 'ana@gmail.com', 'Ana Gómez');
  const contact = (extra = {}) => ({ player: 'ana', email: 'ana@gmail.com', name: 'Ana Gómez', verified: true, ...extra });
  const ref = (db: Firestore, uid = 'ana') => doc(db, 'contacts', uid);

  it('an account keeps its own email and name, as they are in it', async () => {
    await assertSucceeds(setDoc(ref(ana()), contact()));
    await assertSucceeds(setDoc(ref(ana()), contact()));
    await assertSucceeds(getDoc(ref(ana())));
    await assertSucceeds(setDoc(ref(account('bob', 'bob@x.com'), 'bob'), { player: 'bob', email: 'bob@x.com', name: '', verified: true }));
    for (const fake of [{ email: 'otro@gmail.com' }, { name: 'Otra' }, { player: 'bob' }, { verified: false }, { extra: 1 }])
      await assertFails(setDoc(ref(ana()), contact(fake)));
    await assertFails(setDoc(ref(ana(), 'bob'), contact()));
    await assertFails(setDoc(ref(guest()), contact()));
  });
  it('only the admin reads the others: not players, not mods', async () => {
    await setDoc(ref(ana()), contact());
    await seedRole('jefa', 'admin');
    await seedRole('mod', 'mod');
    await assertSucceeds(getDocs(collection(as('jefa'), 'contacts')));
    for (const uid of ['bob', 'mod']) {
      await assertFails(getDoc(ref(as(uid))));
      await assertFails(getDocs(collection(as(uid), 'contacts')));
    }
    await assertFails(getDoc(ref(guest())));
    await assertFails(deleteDoc(ref(as('bob'))));
    await assertSucceeds(deleteDoc(ref(as('jefa'))));
  });
  it('a linked account is kept under its player, who can drop it', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore() as unknown as Firestore, 'aliases', 'anaU'), { player: 'ana', unsam: true }));
    const alias = account('anaU', 'ana@unsam.edu.ar', 'Ana');
    await assertFails(setDoc(ref(alias, 'anaU'), { player: 'anaU', email: 'ana@unsam.edu.ar', name: 'Ana', verified: true }));
    await assertSucceeds(setDoc(ref(alias, 'anaU'), { player: 'ana', email: 'ana@unsam.edu.ar', name: 'Ana', verified: true }));
    await assertSucceeds(deleteDoc(ref(ana(), 'anaU')));
  });
});

describe('moderation', () => {
  beforeEach(async () => {
    await seedRole('jefa', 'admin');
    await seedRole('mod', 'mod');
    await claim(as('ana'), 'ana', 'Ana');
    await setDoc(doc(as('ana'), 'scores', 'ana'), score(60, 2));
    await setDoc(doc(as('ana'), 'contributors', 'ana'), { github: 'ana-dev', createdAt: serverTimestamp() });
  });

  it('players do not read or delete each other', async () => {
    const db = as('bob');
    await assertFails(getDocs(collection(db, 'users')));
    await assertFails(getDoc(doc(db, 'users', 'ana')));
    await assertFails(deleteDoc(doc(db, 'scores', 'ana')));
    await assertFails(deleteDoc(doc(db, 'users', 'ana')));
    await assertFails(deleteDoc(doc(db, 'nicknames', 'ana')));
    await assertFails(getDocs(collection(db, 'contributors')));
  });
  it('a mod lists players and deletes a fake score, but does not see access requests', async () => {
    const db = as('mod');
    await assertSucceeds(getDocs(collection(db, 'users')));
    await assertSucceeds(deleteDoc(doc(db, 'scores', 'ana')));
    await assertFails(getDocs(collection(db, 'contributors')));
  });
  it('the admin lists access requests', async () => {
    await assertSucceeds(getDocs(collection(as('jefa'), 'contributors')));
  });
  it('after a nickname reset the player claims a new one', async () => {
    const db = as('mod'), b = writeBatch(db);
    for (const [c, id] of [['users', 'ana'], ['nicknames', 'ana'], ['scores', 'ana']]) b.delete(doc(db, c, id));
    await assertSucceeds(b.commit());
    await assertSucceeds(claim(as('ana'), 'ana', 'Ana2'));
  });
});

describe('daily challenge', () => {
  const day = (offset = 0) => String(Math.floor((Date.now() - 3 * 3600_000) / 86_400_000) + offset);
  const ref = (db: Firestore, uid = 'ana', offset = 0) => doc(db, 'daily', day(offset), 'scores', uid);
  beforeEach(() => claim(as('ana'), 'ana', 'Ana'));

  it('a player saves today\'s run and anyone reads the ranking', async () => {
    await assertSucceeds(setDoc(ref(as('ana')), score(60, 2)));
    await assertSucceeds(getDocs(collection(guest(), 'daily', day(), 'scores')));
  });
  it('rejects other days, guests, other players, fake nicknames, extra fields and implausible scores', async () => {
    for (const offset of [-1, 1]) await assertFails(setDoc(ref(as('ana'), 'ana', offset), score(60, 2)));
    await assertFails(setDoc(ref(guest()), score(60, 2)));
    await assertFails(setDoc(ref(as('bob')), score(60, 2)));
    await assertFails(setDoc(ref(as('ana')), score(60, 2, 'Admin')));
    await assertFails(setDoc(ref(as('ana')), { ...score(60, 2), tag: 'EH' }));
    await assertFails(setDoc(ref(as('ana')), score(999_980, 2)));
  });
  it('keeps the best run only, at most one every 10 s, and staff can delete it', async () => {
    await setDoc(ref(as('ana')), score(100, 4));
    await assertFails(setDoc(ref(as('ana')), score(40, 4)));
    await assertFails(setDoc(ref(as('ana')), score(120, 4))); // too soon
    await assertFails(deleteDoc(ref(as('ana'))));
    await seedRole('mod', 'mod');
    await assertSucceeds(deleteDoc(ref(as('mod'))));
  });
  it('a later better run replaces it', async () => {
    const old = { ...score(100, 4), updatedAt: new Date(Date.now() - 60_000) };
    await env.withSecurityRulesDisabled((ctx) => setDoc(ref(ctx.firestore() as unknown as Firestore), old));
    await assertSucceeds(setDoc(ref(as('ana')), score(120, 4)));
  });
});

describe('stats', () => {
  // Same day id as the rules and countPlay: days since 1970 in Argentina (UTC-3).
  const today = () => String(Math.floor((Date.now() - 3 * 3600_000) / 86_400_000));
  const bump = (db: Firestore, field: string, day = today(), by = 1) =>
    setDoc(doc(db, 'stats', day), { [field]: increment(by) }, { merge: true });

  it('guests and players add one game each', async () => {
    await assertSucceeds(bump(guest(), 'guest'));
    await assertSucceeds(bump(guest(), 'guest'));
    await assertSucceeds(bump(as('ana'), 'member'));
    await seedRole('mod', 'mod');
    const snap = await getDoc(doc(as('mod'), 'stats', today()));
    if (snap.data()?.guest !== 2 || snap.data()?.member !== 1) throw new Error(JSON.stringify(snap.data()));
  });
  it('rejects member without login, other days, other fields and jumps', async () => {
    await assertFails(bump(guest(), 'member'));
    await assertFails(bump(guest(), 'guest', String(Number(today()) - 1)));
    await assertFails(bump(guest(), 'guest', String(Number(today()) + 1)));
    await assertFails(bump(guest(), 'otro'));
    await assertFails(bump(guest(), 'guest', today(), 2));
    await bump(guest(), 'guest');
    await assertFails(bump(guest(), 'guest', today(), 5));
    await assertFails(setDoc(doc(as('ana'), 'stats', today()), { guest: increment(1), member: increment(1) }, { merge: true }));
  });
  it('counts the save-your-score invitation: shown and tapped by anyone, saved only with a login', async () => {
    await assertSucceeds(bump(guest(), 'invite'));
    await assertSucceeds(bump(guest(), 'inviteTap'));
    await assertFails(bump(guest(), 'inviteSaved'));
    await assertSucceeds(bump(as('ana'), 'inviteSaved'));
    await assertFails(bump(guest(), 'invite', today(), 2));
  });
  it('counts challenge links sent and visits from one, with or without a login', async () => {
    await assertSucceeds(bump(guest(), 'share'));
    await assertSucceeds(bump(as('ana'), 'share'));
    await assertSucceeds(bump(guest(), 'challenged'));
    await assertFails(bump(guest(), 'share', today(), 3));
  });
  it('only staff reads the counters', async () => {
    await bump(guest(), 'guest');
    await assertFails(getDoc(doc(guest(), 'stats', today())));
    await assertFails(getDoc(doc(as('ana'), 'stats', today())));
  });
});

describe('linked accounts and UNSAM profile', () => {
  // A Google sign-in, as Firebase puts it in the token. UNSAM accounts are Google Workspace.
  const google = (uid: string, email: string) => env.authenticatedContext(uid, {
    email, email_verified: true, firebase: { sign_in_provider: 'google.com', identities: { 'google.com': [uid] } },
  } as never).firestore() as unknown as Firestore;
  const ana = () => google('ana', 'ana@gmail.com');
  const anaUnsam = () => google('anaU', 'ana@estudiantes.unsam.edu.ar');
  const profile = (via: string, extra = {}) => ({ role: 'estudiante', school: 'ECyT', career: 'lic-software', year: 2024, via, ...extra });
  // What linkAccount does: the player offers the link, the alias accepts and uses it up in one batch.
  async function link(alias = anaUnsam(), aliasUid = 'anaU', unsam = true) {
    await setDoc(doc(ana(), 'links', 'ana'), { alias: aliasUid });
    const b = writeBatch(alias);
    b.set(doc(alias, 'aliases', aliasUid), { player: 'ana', unsam });
    b.delete(doc(alias, 'links', 'ana'));
    return b.commit();
  }
  beforeEach(() => claim(ana(), 'ana', 'Ana'));

  it('a second account becomes an alias and plays as the same player', async () => {
    await assertSucceeds(link());
    const alias = anaUnsam();
    await assertSucceeds(getDoc(doc(alias, 'users', 'ana')));
    await assertSucceeds(setDoc(doc(alias, 'scores', 'ana'), score(60, 2)));
    await assertSucceeds(getDocs(query(collection(ana(), 'aliases'), where('player', '==', 'ana'))));
  });
  it('the link is single-use: after QUITAR the account cannot link itself again', async () => {
    await setDoc(doc(ana(), 'links', 'ana'), { alias: 'anaU' });
    await assertFails(setDoc(doc(anaUnsam(), 'aliases', 'anaU'), { player: 'ana', unsam: true })); // without using it up
    await link();
    await deleteDoc(doc(ana(), 'aliases', 'anaU'));
    await assertFails(setDoc(doc(anaUnsam(), 'aliases', 'anaU'), { player: 'ana', unsam: true }));
  });
  it('no alias without the player asking for it, or onto somebody else', async () => {
    await assertFails(setDoc(doc(anaUnsam(), 'aliases', 'anaU'), { player: 'ana', unsam: true }));
    await setDoc(doc(ana(), 'links', 'ana'), { alias: 'otro' });
    await assertFails(setDoc(doc(anaUnsam(), 'aliases', 'anaU'), { player: 'ana', unsam: true }));
    await assertFails(setDoc(doc(as('bob'), 'links', 'ana'), { alias: 'bob' }));
  });
  it('unsam must match the account: a gmail cannot claim it, a UNSAM one cannot hide it', async () => {
    await assertFails(link(google('anaG2', 'ana2@gmail.com'), 'anaG2', true));
    await assertFails(link(anaUnsam(), 'anaU', false));
    await assertFails(link(google('evil', 'x@unsam.edu.ar.evil.com'), 'evil', true));
  });
  it('an account that already has its own player cannot become an alias', async () => {
    await claim(as('bob'), 'bob', 'Bob');
    await assertFails(link(as('bob'), 'bob', false));
  });
  it('the UNSAM profile needs a verified UNSAM account', async () => {
    await assertFails(setDoc(doc(ana(), 'profiles', 'ana'), profile('ana')));
    await link();
    await assertSucceeds(setDoc(doc(ana(), 'profiles', 'ana'), profile('anaU')));
    await assertFails(setDoc(doc(as('bob'), 'profiles', 'bob'), profile('anaU'))); // borrowing somebody's alias
    await assertFails(getDoc(doc(as('bob'), 'profiles', 'ana')));
  });
  it('signed in with the UNSAM account itself, no alias needed', async () => {
    const u = google('uni', 'uni@unsam.edu.ar');
    await claim(u, 'uni', 'Uni');
    await assertSucceeds(setDoc(doc(u, 'profiles', 'uni'), profile('uni', { role: 'docente', school: 'EH', career: 'posgrado' })));
  });
  it('rejects values off the lists', async () => {
    await link();
    const db = ana();
    await assertFails(setDoc(doc(db, 'profiles', 'ana'), profile('anaU', { role: 'rector' })));
    await assertFails(setDoc(doc(db, 'profiles', 'ana'), profile('anaU', { school: 'Harvard' })));
    await assertFails(setDoc(doc(db, 'profiles', 'ana'), profile('anaU', { career: 'Ingeniería' }))); // free text
    await assertFails(setDoc(doc(db, 'profiles', 'ana'), profile('anaU', { career: 'lic-filosofia' }))); // not ECyT's
    await assertFails(setDoc(doc(db, 'profiles', 'ana'), profile('anaU', { year: 3000 })));
    await assertFails(setDoc(doc(db, 'profiles', 'ana'), profile('anaU', { email: 'ana@gmail.com' })));
  });
  it('the ranking tags must be the profile school and career, and follow them without a new record', async () => {
    await link();
    const db = ana();
    const tags = (tag: string, career: string) => ({ tag, career });
    await assertFails(setDoc(doc(db, 'scores', 'ana'), { ...score(60, 2), ...tags('ECyT', 'lic-software') })); // no profile
    await setDoc(doc(db, 'profiles', 'ana'), profile('anaU'));
    await assertFails(setDoc(doc(db, 'scores', 'ana'), { ...score(60, 2), ...tags('EH', 'lic-software') }));
    await assertFails(setDoc(doc(db, 'scores', 'ana'), { ...score(60, 2), ...tags('ECyT', 'ing-electronica') }));
    await assertFails(setDoc(doc(db, 'scores', 'ana'), { ...score(60, 2), tag: 'ECyT' })); // both or neither
    await assertSucceeds(setDoc(doc(db, 'scores', 'ana'), { ...score(60, 2), ...tags('ECyT', 'lic-software') }));
    await setDoc(doc(db, 'profiles', 'ana'), profile('anaU', { school: 'EH', career: 'lic-filosofia' }));
    await assertSucceeds(setDoc(doc(db, 'scores', 'ana'), tags('EH', 'lic-filosofia'), { merge: true }));
    await assertFails(setDoc(doc(db, 'scores', 'ana'), { ...tags('EH', 'lic-filosofia'), best: 9999 }, { merge: true }));
  });
  it('signed in with the alias, MI CUENTA reads, links and removes accounts like the player', async () => {
    await link();
    const alias = anaUnsam();
    const mine = () => query(collection(alias, 'aliases'), where('player', '==', 'ana'));
    await assertSucceeds(getDocs(mine()));
    await assertSucceeds(getDoc(doc(alias, 'profiles', 'ana')));
    await assertSucceeds(setDoc(doc(alias, 'profiles', 'ana'), profile('anaU')));
    await assertSucceeds(setDoc(doc(alias, 'links', 'ana'), { alias: 'anaG2' }));
    const other = google('anaG2', 'ana2@gmail.com'), b = writeBatch(other);
    b.set(doc(other, 'aliases', 'anaG2'), { player: 'ana', unsam: false });
    b.delete(doc(other, 'links', 'ana'));
    await assertSucceeds(b.commit());
    await assertSucceeds(deleteDoc(doc(alias, 'aliases', 'anaG2')));
    await assertSucceeds(deleteDoc(doc(alias, 'links', 'ana')));
    // Nobody else does, and once removed the alias doesn't either.
    await assertFails(getDocs(query(collection(as('bob'), 'aliases'), where('player', '==', 'ana'))));
    await assertFails(setDoc(doc(as('bob'), 'links', 'ana'), { alias: 'bob2' }));
    await deleteDoc(doc(ana(), 'aliases', 'anaU'));
    await assertFails(getDocs(mine()));
    await assertFails(setDoc(doc(alias, 'links', 'ana'), { alias: 'anaG2' }));
  });
  it('an alias of the admin is the admin', async () => {
    await seedRole('ana', 'admin');
    await link();
    await assertSucceeds(getDocs(collection(anaUnsam(), 'contributors')));
  });
});
