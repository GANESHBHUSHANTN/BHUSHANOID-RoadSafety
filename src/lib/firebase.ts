import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  limit,
  deleteDoc,
  setDoc,
  serverTimestamp,
  orderBy,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google first.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export interface CorridorSnapshotDoc {
  id: string;
  ownerId: string;
  title: string;
  avgRiskScore: number;
  criticalCount: number;
  activeHazardCount: number;
  monsoonSim: boolean;
  peakSim: boolean;
  notes: string;
  createdAt?: Timestamp;
}

export async function upsertUserProfile(user: User) {
  const path = `users/${user.uid}`;
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Operator').slice(0, 100);
  try {
    await setDoc(
      doc(db, 'users', user.uid),
      {
        uid: user.uid,
        displayName,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCorridorSnapshot(input: {
  title: string;
  avgRiskScore: number;
  criticalCount: number;
  activeHazardCount: number;
  monsoonSim: boolean;
  peakSim: boolean;
  notes: string;
}) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required to save corridor snapshots.');
  const path = 'snapshots';
  try {
    const safeTitle = input.title.trim().slice(0, 120) || 'ORR Snapshot';
    const safeNotes = input.notes.trim().slice(0, 600);
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      title: safeTitle,
      avgRiskScore: Math.max(0, Math.min(100, Math.round(input.avgRiskScore))),
      criticalCount: Math.max(0, Math.min(1000, Math.round(input.criticalCount))),
      activeHazardCount: Math.max(0, Math.min(1000, Math.round(input.activeHazardCount))),
      monsoonSim: Boolean(input.monsoonSim),
      peakSim: Boolean(input.peakSim),
      notes: safeNotes,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listCorridorSnapshots(): Promise<CorridorSnapshotDoc[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'snapshots';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CorridorSnapshotDoc, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCorridorSnapshot(id: string) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required.');
  const path = `snapshots/${id}`;
  try {
    await deleteDoc(doc(db, 'snapshots', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
