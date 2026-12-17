import { getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

// Pass firestoreDatabaseId when configured
const firestoreDatabaseId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;

function createResilientFirestore(): Firestore {
  // Prefer auto-detect long-polling + multi-tab persistent cache so proxied/iframe
  // environments do not stall for 30s on blocked WebChannel streams and report offline.
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firestoreDatabaseId
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
          localCache: memoryLocalCache(),
        },
        firestoreDatabaseId
      );
    } catch {
      return firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
    }
  }
}

export const db: Firestore = createResilientFirestore();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export type FirestoreConnectionStatus = 'connecting' | 'online' | 'offline';

let connectionStatus: FirestoreConnectionStatus = 'connecting';
const connectionListeners = new Set<(status: FirestoreConnectionStatus) => void>();

function setConnectionStatus(next: FirestoreConnectionStatus) {
  if (connectionStatus === next) return;
  connectionStatus = next;
  connectionListeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function getFirestoreConnectionStatus(): FirestoreConnectionStatus {
  return connectionStatus;
}

export function subscribeFirestoreConnectionStatus(
  listener: (status: FirestoreConnectionStatus) => void
): () => void {
  connectionListeners.add(listener);
  listener(connectionStatus);
  return () => {
    connectionListeners.delete(listener);
  };
}

function isOfflineFirestoreError(error: unknown): boolean {
  if (!error) return false;
  const code = typeof (error as { code?: unknown }).code === 'string' ? (error as { code: string }).code : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    msg.includes('the client is offline') ||
    msg.includes('client is offline') ||
    msg.includes('failed to get document because the client is offline')
  );
}

// Validate server connectivity with automatic network recovery and zero false-positive warnings
export async function testConnection(retryOnOffline = true): Promise<FirestoreConnectionStatus> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setConnectionStatus('offline');
    return 'offline';
  }

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    setConnectionStatus('online');
    return 'online';
  } catch (error) {
    const code = typeof (error as { code?: unknown }).code === 'string' ? (error as { code: string }).code : '';
    // A permission-denied response proves Firestore server connectivity is active.
    if (code === 'permission-denied' || (error instanceof Error && error.message.includes('Missing or insufficient permissions'))) {
      setConnectionStatus('online');
      return 'online';
    }

    if (isOfflineFirestoreError(error)) {
      if (retryOnOffline) {
        try {
          await enableNetwork(db);
        } catch {
          // Ignore enableNetwork failures during transient disconnects
        }
        await new Promise((resolve) => setTimeout(resolve, 1500));
        return testConnection(false);
      }
      setConnectionStatus('offline');
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        console.error('Please check your Firebase configuration.');
      }
      return 'offline';
    }

    return connectionStatus;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void enableNetwork(db)
      .catch(() => undefined)
      .then(() => testConnection(false));
  });
  window.addEventListener('offline', () => {
    setConnectionStatus('offline');
  });
  void testConnection(true);
}

