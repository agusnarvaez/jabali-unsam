import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};
const useEmulators = env.VITE_USE_EMULATORS === '1';

/** Without config the game still runs as guest-only (no login, no ranking). */
export const firebaseEnabled = Boolean(config.apiKey) || useEmulators;

const options = useEmulators && !config.apiKey ? { apiKey: 'demo', projectId: 'demo-jabali' } : config;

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
