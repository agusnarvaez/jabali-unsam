import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { firebaseEnabled, options, useEmulators } from './config';

export { firebaseEnabled };

/** Auth and Firestore of one Firebase app; `name` makes a second one, signed in apart (linking accounts). */
export function firebaseApp(name?: string) {
  const app = name ? initializeApp(options, name) : initializeApp(options);
  const appAuth = getAuth(app), appDb = getFirestore(app);
  if (useEmulators) {
    connectAuthEmulator(appAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(appDb, '127.0.0.1', 8080);
  }
  return { app, auth: appAuth, db: appDb };
}

const main = firebaseEnabled ? firebaseApp() : null;
export const auth = main?.auth ?? null;
export const db = main?.db ?? null;
