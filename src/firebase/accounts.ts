import { deleteApp } from 'firebase/app';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { isUnsamEmail, rankingTags, type Profile } from '../logic/unsam';
import { db, firebaseApp } from './app';
import { getPlayer, reloadPlayer } from './player';
import { forgetRecentScores } from './scores';

export interface Alias { uid: string; unsam: boolean }

/**
 * Links a second Google account (say the UNSAM one) to the signed-in player: from then on, signing in with either plays
 * as the same player. Firebase allows one Google account per user, so the second one signs in on a second Firebase app
 * and becomes an alias (aliases/{uid} in firestore.rules): the player writes links/{player}, then the alias accepts.
 */
export async function linkAccount() {
  const player = getPlayer();
  if (!player?.nickname) throw new Error('Primero ingresá y elegí tu apodo');
  const second = firebaseApp('link');
  try {
    const { user } = await signInWithPopup(second.auth, new GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' }));
    if (user.uid === player.uid) throw new Error('Esa es la misma cuenta con la que entraste');
    await setDoc(doc(db!, 'links', player.uid), { alias: user.uid });
    // The alias accepts and uses up the link in one batch (the rules require both).
    const accept = writeBatch(second.db);
    accept.set(doc(second.db, 'aliases', user.uid), { player: player.uid, unsam: isUnsamEmail(user.email) });
    accept.delete(doc(second.db, 'links', player.uid));
    await accept.commit().catch(() => {
      throw new Error('Esa cuenta ya tiene su propio jugador o ya está vinculada');
    });
  } finally {
    await signOut(second.auth).catch(() => {}); // never leave the second account signed in on this device
    await deleteApp(second.app);
  }
}

export async function listAliases(player: string): Promise<Alias[]> {
  const snap = await getDocs(query(collection(db!, 'aliases'), where('player', '==', player)));
  return snap.docs.map((d) => ({ uid: d.id, unsam: d.data().unsam === true }));
}

/** QUITAR: the account stops playing as this player. Also drops a pending link, in case one was left half done. */
export async function unlink(alias: string) {
  await deleteDoc(doc(db!, 'aliases', alias));
  await deleteDoc(doc(db!, 'contacts', alias)).catch(() => undefined); // it may never have signed in
  await deleteDoc(doc(db!, 'links', getPlayer()!.uid));
}

export async function getProfile(player: string) {
  const snap = await getDoc(doc(db!, 'profiles', player));
  return snap.exists() ? (snap.data() as Profile) : null;
}

/** Saves the UNSAM profile and moves the ranking tags to the new school and career (the rules allow a tags-only update). */
export async function saveProfile(player: string, profile: Profile) {
  await setDoc(doc(db!, 'profiles', player), profile);
  await retag(player, rankingTags(profile));
}

export async function deleteProfile(player: string) {
  await retag(player, {}); // first: the rules check the tags against the profile
  await deleteDoc(doc(db!, 'profiles', player));
}

async function retag(player: string, tags: { tag?: string; career?: string }) {
  const ref = doc(db!, 'scores', player);
  if ((await getDoc(ref)).exists())
    await setDoc(ref, { tag: tags.tag ?? deleteField(), career: tags.career ?? deleteField() }, { merge: true });
  forgetRecentScores();
  await reloadPlayer();
}
