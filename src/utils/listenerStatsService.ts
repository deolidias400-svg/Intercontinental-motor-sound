import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

const SESSION_ID_KEY = 'intercontinental_listener_session_id';
const SESSION_COUNTED_KEY = 'intercontinental_listener_session_counted';
const ACTIVE_WINDOW_MS = 180_000; // 3 minutes freshness window

function sanitizeId(raw: string, fallback: string, minLen = 1, maxLen = 64): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  if (cleaned.length >= minLen) return cleaned;
  return fallback;
}

export function getOrCreateListenerSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const sessionId = sanitizeId(`v8_${randomPart}`, `v8_${Date.now().toString(36)}`, 8, 64);
    sessionStorage.setItem(SESSION_ID_KEY, sessionId);
    return sessionId;
  } catch {
    return `v8_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

let incrementInFlight: Promise<void> | null = null;
let hasCountedInMemory = false;

export async function incrementGlobalListenerCountOnce(): Promise<void> {
  if (hasCountedInMemory) return;
  try {
    if (sessionStorage.getItem(SESSION_COUNTED_KEY) === '1') {
      hasCountedInMemory = true;
      return;
    }
  } catch {
    // Ignore storage unavailability
  }

  if (incrementInFlight) {
    return incrementInFlight;
  }

  const statsPath = 'radio_stats/global';
  const statsRef = doc(db, 'radio_stats', 'global');

  incrementInFlight = (async () => {
    try {
      const snap = await getDoc(statsRef);
      if (!snap.exists()) {
        await setDoc(statsRef, {
          totalListeners: 1,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(statsRef, {
          totalListeners: increment(1),
          updatedAt: serverTimestamp(),
        });
      }

      hasCountedInMemory = true;
      try {
        sessionStorage.setItem(SESSION_COUNTED_KEY, '1');
      } catch {
        // Ignore storage unavailability
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, statsPath);
    } finally {
      incrementInFlight = null;
    }
  })();

  return incrementInFlight;
}

let sessionWriteChain: Promise<void> = Promise.resolve();
const knownExistingSessions = new Set<string>();

export async function upsertListenerSession(params: {
  sessionId: string;
  stationId: string;
  isActive: boolean;
  isPlaying: boolean;
}): Promise<void> {
  const safeSessionId = sanitizeId(params.sessionId, 'v8_fallback_session', 8, 64);
  const safeStationId = sanitizeId(params.stationId, 'intercontinental-v8', 1, 64);
  const docPath = `listener_sessions/${safeSessionId}`;
  const sessionRef = doc(db, 'listener_sessions', safeSessionId);

  const runTask = async () => {
    try {
      if (!knownExistingSessions.has(safeSessionId)) {
        const snap = await getDoc(sessionRef);
        if (!snap.exists()) {
          await setDoc(sessionRef, {
            sessionId: safeSessionId,
            stationId: safeStationId,
            isActive: Boolean(params.isActive),
            isPlaying: Boolean(params.isPlaying),
            createdAt: serverTimestamp(),
            lastSeenAt: serverTimestamp(),
          });
          knownExistingSessions.add(safeSessionId);
          return;
        }
        knownExistingSessions.add(safeSessionId);
      }

      try {
        await updateDoc(sessionRef, {
          stationId: safeStationId,
          isActive: Boolean(params.isActive),
          isPlaying: Boolean(params.isPlaying),
          lastSeenAt: serverTimestamp(),
        });
      } catch (err: any) {
        if (err?.code === 'not-found' || err?.code === 'permission-denied') {
          const snap = await getDoc(sessionRef);
          if (!snap.exists()) {
            await setDoc(sessionRef, {
              sessionId: safeSessionId,
              stationId: safeStationId,
              isActive: Boolean(params.isActive),
              isPlaying: Boolean(params.isPlaying),
              createdAt: serverTimestamp(),
              lastSeenAt: serverTimestamp(),
            });
            knownExistingSessions.add(safeSessionId);
            return;
          }
        }
        throw err;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  };

  const nextTask = sessionWriteChain.catch(() => {}).then(runTask);
  sessionWriteChain = nextTask.catch(() => {});
  return nextTask;
}

export async function fetchActiveListenerCount(): Promise<number> {
  const path = 'listener_sessions';
  try {
    const q = query(
      collection(db, path),
      where('isActive', '==', true),
      limit(200)
    );
    const snap = await getDocs(q);
    const cutoffMs = Date.now() - ACTIVE_WINDOW_MS;
    let activeCount = 0;

    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const ts = data?.lastSeenAt;
      const ms = typeof ts?.toMillis === 'function' ? ts.toMillis() : Date.now();
      if (ms >= cutoffMs) {
        activeCount += 1;
      }
    });

    return Math.max(1, activeCount);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeGlobalListenerStats(
  onUpdate: (totalListeners: number) => void
): () => void {
  const statsPath = 'radio_stats/global';
  const statsRef = doc(db, 'radio_stats', 'global');

  return onSnapshot(
    statsRef,
    (snap) => {
      if (snap.exists()) {
        const total = Number(snap.data()?.totalListeners);
        onUpdate(Number.isFinite(total) && total > 0 ? total : 1);
      } else {
        onUpdate(1);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, statsPath);
    }
  );
}
