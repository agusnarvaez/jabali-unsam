import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, increment, serverTimestamp, setDoc, writeBatch, type Firestore,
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
  it('only staff reads the counters', async () => {
    await bump(guest(), 'guest');
    await assertFails(getDoc(doc(guest(), 'stats', today())));
    await assertFails(getDoc(doc(as('ana'), 'stats', today())));
  });
});
