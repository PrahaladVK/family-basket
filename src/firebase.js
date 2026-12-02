import { initializeApp } from 'firebase/app';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence,
  browserPopupRedirectResolver, connectAuthEmulator,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, connectFirestoreEmulator,
} from 'firebase/firestore';

export const usingEmulators = import.meta.env.VITE_USE_EMULATORS === 'true' || import.meta.env.MODE === 'emulator';
const CONFIG_KEY = 'firebaseConfig';

// On Firebase Hosting the project config is served at /__/firebase/init.json,
// so nothing needs to be copied into the code. It's also kept on the phone so
// the app still opens with no internet.
async function loadConfig() {
  if (usingEmulators) return { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-family-basket', appId: 'demo' };
  let cfg = null;
  try {
    const res = await fetch('/__/firebase/init.json', { cache: 'no-cache' });
    if (res.ok) {
      cfg = await res.json();
      try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); } catch { /* storage blocked */ }
    }
  } catch { /* offline */ }
  if (!cfg) {
    try { cfg = JSON.parse(localStorage.getItem(CONFIG_KEY)); } catch { cfg = null; }
  }
  if (!cfg?.apiKey || !cfg?.projectId) throw Object.assign(new Error('config'), { code: 'app/config' });
  // Sign-in works most reliably (especially on iPhone) when the auth handler is on the same site as the app.
  const host = location.hostname;
  if (host.endsWith('.web.app') || host.endsWith('.firebaseapp.com')) cfg.authDomain = host;
  return cfg;
}

/** Can this browser store data offline? (Some private modes block it.) */
async function canUseIndexedDB() {
  if (!('indexedDB' in window)) return false;
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('fb-probe');
      req.onsuccess = () => { req.result.close(); resolve(true); };
      req.onerror = () => resolve(false);
      setTimeout(() => resolve(false), 1500);
    } catch { resolve(false); }
  });
}

export let app, auth, db, projectId, offlineStorage = true;

export async function initFirebase() {
  const cfg = await loadConfig();
  projectId = cfg.projectId;
  app = initializeApp(cfg);
  auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  offlineStorage = await canUseIndexedDB();
  try {
    db = initializeFirestore(app, {
      localCache: offlineStorage
        ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
        : memoryLocalCache(),
    });
  } catch (e) {
    console.warn('Offline storage unavailable, using memory only', e);
    offlineStorage = false;
    db = initializeFirestore(app, { localCache: memoryLocalCache() });
  }
  if (usingEmulators) {
    connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, location.hostname, 8080);
  }
}
