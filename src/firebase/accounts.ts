import { deleteApp } from 'firebase/app';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { isUnsamEmail, schoolTag, type Profile } from '../logic/unsam';
import { db, firebaseApp } from './app';
import { getPlayer, reloadPlayer } from './player';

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
    await setDoc(doc(second.db, 'aliases', user.uid), { player: player.uid, unsam: isUnsamEmail(user.email) }).catch(() => {
      throw new Error('Esa cuenta ya tiene su propio jugador o ya está vinculada');
    });
    await signOut(second.auth);
  } finally {
    await deleteApp(second.app);
  }
}

export async function listAliases(player: string): Promise<Alias[]> {
  const snap = await getDocs(query(collection(db!, 'aliases'), where('player', '==', player)));
  return snap.docs.map((d) => ({ uid: d.id, unsam: d.data().unsam === true }));
}

export const unlink = (alias: string) => deleteDoc(doc(db!, 'aliases', alias));

export async function getProfile(player: string) {
  const snap = await getDoc(doc(db!, 'profiles', player));
  return snap.exists() ? (snap.data() as Profile) : null;
}

/** Saves the UNSAM profile and moves the ranking tag to the new school (the rules allow a tag-only update). */
export async function saveProfile(player: string, profile: Profile) {
  await setDoc(doc(db!, 'profiles', player), profile);
  await retag(player, schoolTag(profile.school));
}

export async function deleteProfile(player: string) {
  await retag(player, undefined); // first: the rules check the tag against the profile
  await deleteDoc(doc(db!, 'profiles', player));
}

async function retag(player: string, tag: string | undefined) {
  const ref = doc(db!, 'scores', player);
  if ((await getDoc(ref)).exists()) await setDoc(ref, { tag: tag ?? deleteField() }, { merge: true });
  await reloadPlayer();
}
