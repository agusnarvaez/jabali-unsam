import {
  GoogleAuthProvider, createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, signOut, type User,
} from 'firebase/auth';
import { doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './app';

export interface Player { uid: string; nickname: string | null }

export const NICK_RE = /^[A-Za-z0-9_]{3,16}$/;

let current: Player | null = null;
const listeners = new Set<(p: Player | null) => void>();

export const getPlayer = () => current;
export function onPlayer(cb: (p: Player | null) => void) {
  listeners.add(cb);
  cb(current);
  return () => listeners.delete(cb);
}
function setPlayer(p: Player | null) {
  current = p;
  listeners.forEach((cb) => cb(p));
}

async function loadPlayer(user: User | null) {
  if (!user || !db) return setPlayer(null);
  const snap = await getDoc(doc(db, 'users', user.uid));
  setPlayer({ uid: user.uid, nickname: snap.exists() ? (snap.data().nickname as string) : null });
}
if (auth) onAuthStateChanged(auth, (u) => void loadPlayer(u));

export async function loginGoogle() {
  const cred = await signInWithPopup(auth!, new GoogleAuthProvider());
  await loadPlayer(cred.user);
}
export async function loginEmail(email: string, password: string, register: boolean) {
  const cred = register
    ? await createUserWithEmailAndPassword(auth!, email, password)
    : await signInWithEmailAndPassword(auth!, email, password);
  await loadPlayer(cred.user);
}
export const resetPassword = (email: string) => sendPasswordResetEmail(auth!, email);
export const logout = () => signOut(auth!);

/** Reserves the nickname (case-insensitive, unique) and creates the profile in one transaction. */
export async function claimNickname(nickname: string) {
  const uid = auth!.currentUser!.uid;
  if (!NICK_RE.test(nickname)) throw new Error('El apodo tiene que tener 3 a 16 letras, números o _');
  await runTransaction(db!, async (tx) => {
    const nickRef = doc(db!, 'nicknames', nickname.toLowerCase());
    if ((await tx.get(nickRef)).exists()) throw new Error('Ese apodo ya está tomado');
    tx.set(nickRef, { uid });
    tx.set(doc(db!, 'users', uid), { nickname, createdAt: serverTimestamp() });
  });
  setPlayer({ uid, nickname });
}
