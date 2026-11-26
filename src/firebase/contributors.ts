import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './app';

/** GitHub usernames: letters, digits and single hyphens (not at the ends), up to 39 characters. Same check as the rules. */
export const GITHUB_RE = /^(?=.{1,39}$)[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/;

/** Accepts "user", "@user" or a profile link and returns the bare username. */
export const cleanGithub = (s: string) => s.trim().replace(/^(@|(https?:\/\/)?(www\.)?github\.com\/)/i, '').replace(/\/$/, '');

/** contributors/{uid}: the player's request to join the GitHub repo (the owner invites with scripts/contributors.mjs). */
export async function getAccessRequest(uid: string) {
  const snap = await getDoc(doc(db!, 'contributors', uid));
  return snap.exists() ? (snap.data().github as string) : null;
}

export async function requestAccess(uid: string, github: string) {
  if (!GITHUB_RE.test(github)) throw new Error('Ese usuario de GitHub no es válido');
  await setDoc(doc(db!, 'contributors', uid), { github, createdAt: serverTimestamp() });
}
