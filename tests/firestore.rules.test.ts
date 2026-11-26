import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, writeBatch, type Firestore } from 'firebase/firestore';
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
