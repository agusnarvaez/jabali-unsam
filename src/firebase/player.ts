import {
  GoogleAuthProvider, createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, signOut, type User,
} from 'firebase/auth';
import { doc, getDoc, runTransaction, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from './app';
import { setPlayer } from './session';
import { getWardrobe } from './skins';
import type { School } from '../logic/unsam';

export { getPlayer, onPlayer, type Player } from './session';

export const NICK_RE = /^[A-Za-z0-9_]{3,16}$/;

/** The player an account plays as: itself, or the one it is linked to. */
export async function playerUid(uid: string) {
  const alias = await getDoc(doc(db!, 'aliases', uid));
  return alias.exists() ? (alias.data().player as string) : uid;
}

/** contacts/{account}: the account's email and name, for the admin (the login dialog says so). Written only when they change. */
async function keepContact(user: User, player: string) {
  const { claims } = await user.getIdTokenResult(); // what the rules compare with
  const contact = { player, email: (claims.email as string | undefined) ?? '', name: (claims.name as string | undefined) ?? '', verified: claims.email_verified === true };
  const ref = doc(db!, 'contacts', user.uid), kept = (await getDoc(ref)).data();
  if (!kept || Object.entries(contact).some(([k, v]) => kept[k] !== v)) await setDoc(ref, contact);
}

async function loadPlayer(user: User | null) {
  if (!user || !db) return setPlayer(null);
  const uid = await playerUid(user.uid);
  const [snap, profile, wardrobe] = await Promise.all([getDoc(doc(db, 'users', uid)), getDoc(doc(db, 'profiles', uid)), getWardrobe(uid).catch(() => null)]); // a uniform is no reason not to get in
  setPlayer({ uid, nickname: snap.exists() ? (snap.data().nickname as string) : null, school: profile.data()?.school as School | undefined, career: profile.data()?.career as string | undefined, skin: wardrobe?.chosen || undefined });
  if (snap.exists()) void keepContact(user, uid).catch(() => undefined); // playing doesn't depend on it
}
/** Reloads the player after linking an account or changing the profile. */
export const reloadPlayer = () => loadPlayer(auth!.currentUser);
/** Settles once it is known whether someone had signed in on this device before. */
export const sessionKnown = new Promise<void>((known) => {
  // Offline the player can't be read: nobody, until the next change.
  if (auth) onAuthStateChanged(auth, (u) => void loadPlayer(u).catch(() => undefined).then(known));
  else known();
});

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
  const user = auth!.currentUser!, { uid } = user;
  if (!NICK_RE.test(nickname)) throw new Error('El apodo tiene que tener 3 a 16 letras, números o _');
  await runTransaction(db!, async (tx) => {
    const nickRef = doc(db!, 'nicknames', nickname.toLowerCase());
    if ((await tx.get(nickRef)).exists()) throw new Error('Ese apodo ya está tomado');
    tx.set(nickRef, { uid });
    tx.set(doc(db!, 'users', uid), { nickname, createdAt: serverTimestamp() });
  });
  setPlayer({ uid, nickname });
  void keepContact(user, uid).catch(() => undefined);
}
