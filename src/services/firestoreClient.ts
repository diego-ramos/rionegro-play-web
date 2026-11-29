import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Firestore, collection, doc, getFirestore, onSnapshot } from 'firebase/firestore';
import { env } from '../config/env';
import { BackendPublicBoard } from '../types/rionegroPlay';

let cachedDb: Firestore | null = null;

function getFirestoreDb(): Firestore | null {
  if (!env.isFirebaseConfigured) return null;
  if (cachedDb) return cachedDb;

  try {
    const app: FirebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(env.firebaseConfig);
    cachedDb = getFirestore(app);
    return cachedDb;
  } catch {
    return null;
  }
}

export function subscribePublicBoard(
  torneoId: string,
  categoriaId: string,
  onBoard: (board: BackendPublicBoard, latencyMs: number) => void,
  onError?: (err: Error) => void
): () => void {
  const db = getFirestoreDb();
  if (!db) {
    return () => {};
  }

  const ref = doc(db, 'pilot_torneos', torneoId, 'public_boards', categoriaId);
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data() as BackendPublicBoard;
      let latencyMs = 180;
      if (data.ultimaActualizacionISO) {
        const diff = Date.now() - Date.parse(data.ultimaActualizacionISO);
        if (Number.isFinite(diff) && diff >= 15 && diff < 15000) {
          latencyMs = Math.round(diff);
        }
      }
      onBoard(data, latencyMs);
    },
    (error) => {
      onError?.(error);
    }
  );
}

export function subscribeAllPublicBoards(
  torneoId: string,
  onBoardChange: (board: BackendPublicBoard, isInitial: boolean) => void,
  onError?: (err: Error) => void
): () => void {
  const db = getFirestoreDb();
  if (!db) {
    return () => {};
  }

  let isInitial = true;
  const colRef = collection(db, 'pilot_torneos', torneoId, 'public_boards');
  return onSnapshot(
    colRef,
    (snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === 'added' || change.type === 'modified') {
          const data = change.doc.data() as BackendPublicBoard;
          if (data && data.categoriaId) {
            onBoardChange(data, isInitial);
          }
        }
      }
      isInitial = false;
    },
    (error) => {
      onError?.(error);
    }
  );
}
