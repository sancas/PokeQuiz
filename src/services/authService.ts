import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../lib/firebase';

export interface AdminUser {
  uid: string;
  email: string;
  isDemo: boolean;
}

const DEMO_AUTH_KEY = 'pokequiz_demo_admin_session';

function mapFirebaseUser(user: User | null): AdminUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email ?? 'admin@pokequiz',
    isDemo: false,
  };
}

export function subscribeAdminAuth(callback: (user: AdminUser | null) => void): () => void {
  if (!isFirebaseConfigured || !auth) {
    const saved = sessionStorage.getItem(DEMO_AUTH_KEY);
    callback(
      saved
        ? { uid: 'demo-admin', email: 'admin@demo.local', isDemo: true }
        : null,
    );
    return () => {};
  }

  return onAuthStateChanged(auth, (firebaseUser) => {
    callback(mapFirebaseUser(firebaseUser));
  });
}

export async function loginAdmin(email: string, password: string): Promise<AdminUser> {
  if (!isFirebaseConfigured || !auth) {
    sessionStorage.setItem(DEMO_AUTH_KEY, '1');
    return {
      uid: 'demo-admin',
      email: email.trim() || 'admin@demo.local',
      isDemo: true,
    };
  }

  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return mapFirebaseUser(credential.user)!;
}

export async function logoutAdmin(): Promise<void> {
  if (!isFirebaseConfigured || !auth) {
    sessionStorage.removeItem(DEMO_AUTH_KEY);
    return;
  }
  await signOut(auth);
}
