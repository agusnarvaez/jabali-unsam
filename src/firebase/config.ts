// Without the Firebase SDK, so the game can ask before it loads (see online.ts).
const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};
export const useEmulators = env.VITE_USE_EMULATORS === '1';

/** Without config the game still runs as guest-only (no login, no ranking). */
export const firebaseEnabled = Boolean(config.apiKey) || useEmulators;

export const options = useEmulators && !config.apiKey ? { apiKey: 'demo', projectId: 'demo-jabali' } : config;
