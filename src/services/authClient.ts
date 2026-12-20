import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
  reauthenticateWithCredential,
  EmailAuthProvider,
  updatePassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { User, UserRole } from '../types';

export const PRIMARY_ADMIN_EMAIL = 'xyperistech@gmail.com';

const MAX_NAME_LEN = 120;
const MAX_DEPT_LEN = 100;
const MAX_EMAIL_LEN = 200;

let onUnauthorizedCallback: (() => void) | null = null;
// Prevents onAuthStateChanged from racing ahead of signupAccount's profile name/department save
let suppressAuthObserver = false;
// Deduplicates concurrent ensureUserProfile() calls for the same UID
const inFlightProfileLoads = new Map<string, Promise<User>>();

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedCallback = handler;
}

export async function getAccessToken(): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken();
  } catch {
    return null;
  }
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = await getAccessToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(input, { ...init, headers });
  if (response.status === 401 && auth.currentUser) {
    if (onUnauthorizedCallback) onUnauthorizedCallback();
  }
  return response;
}

function defaultDepartmentForRole(role: UserRole): string {
  if (role === 'super_admin') return 'Executive / Founder';
  if (role === 'finance_manager') return 'Finance & GST Compliance';
  return 'Client Partnerships & Sales';
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function isVerifiedPrimaryAdmin(fbUser: FirebaseUser): boolean {
  return (
    Boolean(fbUser.emailVerified) &&
    (fbUser.email || '').trim().toLowerCase() === PRIMARY_ADMIN_EMAIL
  );
}

function mapFirebaseAuthError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new Error('Invalid email or password.');
    case 'auth/invalid-email':
      return new Error('Please enter a valid email address.');
    case 'auth/email-already-in-use':
      return new Error('An account with this email already exists. Please sign in instead.');
    case 'auth/account-exists-with-different-credential':
      return new Error(
        'An account already exists with this email using a different sign-in method. Try signing in with email/password or Google.'
      );
    case 'auth/weak-password':
      return new Error('Password must be at least 6 characters long (8+ recommended).');
    case 'auth/too-many-requests':
      return new Error('Too many attempts. Please wait a few minutes and try again.');
    case 'auth/network-request-failed':
      return new Error('Network error while contacting Firebase Authentication. Check your internet connection.');
    case 'auth/popup-closed-by-user':
      return new Error('Google sign-in window was closed before completing sign-in.');
    case 'auth/popup-blocked':
      return new Error('Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.');
    case 'auth/cancelled-popup-request':
      return new Error('Another sign-in popup is already open. Please finish or close it first.');
    case 'auth/unauthorized-domain':
      return new Error(
        'This domain is not yet authorized in Firebase Console (Authentication → Settings → Authorized domains).'
      );
    case 'auth/operation-not-allowed':
      return new Error(
        'This sign-in provider is disabled in Firebase Console. Enable it under Authentication → Sign-in method.'
      );
    case 'auth/requires-recent-login':
      return new Error('For security, please sign out and sign in again before changing your password.');
    default:
      if (err instanceof Error) return err;
      return new Error('Authentication failed. Please try again.');
  }
}

async function resolveAndSaveUserProfile(
  fbUser: FirebaseUser,
  overrides?: { name?: string; department?: string }
): Promise<User> {
  const uid = fbUser.uid;
  const profilePath = `users/${uid}`;
  const contactPath = `users/${uid}/private/contact`;
  const email = clampString((fbUser.email || '').toLowerCase(), MAX_EMAIL_LEN);
  const verifiedPrimary = isVerifiedPrimaryAdmin(fbUser);

  const profileRef = doc(db, 'users', uid);
  let snap;
  try {
    snap = await getDoc(profileRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  if (snap.exists()) {
    const data = snap.data() as {
      name?: string;
      role?: UserRole;
      department?: string;
    };
    const storedRole: UserRole =
      data.role === 'super_admin' ||
      data.role === 'finance_manager' ||
      data.role === 'sales_executive'
        ? data.role
        : 'sales_executive';

    // Auto-promote verified primary admin if profile was originally created before verification
    let effectiveRole: UserRole = storedRole;
    if (verifiedPrimary && storedRole !== 'super_admin') {
      try {
        await updateDoc(profileRef, {
          role: 'super_admin',
          updatedAt: serverTimestamp(),
        });
        effectiveRole = 'super_admin';
      } catch (err) {
        console.warn('Could not auto-promote verified primary admin profile:', err);
        effectiveRole = 'super_admin';
      }
    }

    return {
      id: uid,
      name: data.name || fbUser.displayName || 'Workspace User',
      email,
      role: effectiveRole,
      department: data.department || defaultDepartmentForRole(effectiveRole),
    };
  }

  const assignedRole: UserRole = verifiedPrimary ? 'super_admin' : 'sales_executive';
  const rawName = overrides?.name || fbUser.displayName || email.split('@')[0] || 'Workspace User';
  const safeName = clampString(rawName, MAX_NAME_LEN) || 'Workspace User';
  const safeDept = clampString(
    overrides?.department || defaultDepartmentForRole(assignedRole),
    MAX_DEPT_LEN
  );

  // Atomically write non-PII profile + isolated PII contact doc (satisfies existsAfter rule)
  const batch = writeBatch(db);
  batch.set(profileRef, {
    uid,
    name: safeName,
    role: assignedRole,
    department: safeDept,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid, 'private', 'contact'), {
    uid,
    email,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${profilePath} + ${contactPath}`);
  }

  return {
    id: uid,
    name: safeName,
    email,
    role: assignedRole,
    department: safeDept,
  };
}

function ensureUserProfile(
  fbUser: FirebaseUser,
  overrides?: { name?: string; department?: string }
): Promise<User> {
  const existing = inFlightProfileLoads.get(fbUser.uid);
  if (existing) return existing;

  const task = resolveAndSaveUserProfile(fbUser, overrides).finally(() => {
    inFlightProfileLoads.delete(fbUser.uid);
  });
  inFlightProfileLoads.set(fbUser.uid, task);
  return task;
}

export function subscribeToAuthState(
  onUser: (user: User | null) => void,
  onReady?: () => void
): () => void {
  return onAuthStateChanged(auth, async (fbUser) => {
    if (suppressAuthObserver) return;
    try {
      if (!fbUser) {
        onUser(null);
        return;
      }
      const profile = await ensureUserProfile(fbUser);
      onUser(profile);
    } catch (err) {
      console.error('Failed to resolve authenticated user profile:', err);
      onUser(null);
    } finally {
      if (onReady) onReady();
    }
  });
}

export async function loginWithGoogle(): Promise<User> {
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    suppressAuthObserver = true;
    try {
      const credential = await signInWithPopup(auth, provider);
      return await ensureUserProfile(credential.user);
    } finally {
      suppressAuthObserver = false;
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('{"error":')) {
      throw err;
    }
    throw mapFirebaseAuthError(err);
  }
}

export async function loginWithCredentials(email: string, password: string): Promise<User> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    suppressAuthObserver = true;
    try {
      const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
      return await ensureUserProfile(credential.user);
    } finally {
      suppressAuthObserver = false;
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('{"error":')) {
      throw err;
    }
    throw mapFirebaseAuthError(err);
  }
}

export async function signupAccount(params: {
  name: string;
  email: string;
  password: string;
  department?: string;
}): Promise<User> {
  try {
    const cleanName = clampString(params.name, MAX_NAME_LEN);
    const cleanEmail = clampString(params.email.toLowerCase(), MAX_EMAIL_LEN);
    const cleanDept = params.department ? clampString(params.department, MAX_DEPT_LEN) : '';

    if (cleanName.length < 2) {
      throw new Error('Please enter your full name (at least 2 characters).');
    }
    if (params.password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    // Hold observer until displayName and Firestore profile are saved atomically
    suppressAuthObserver = true;
    try {
      const credential = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
      await updateProfile(credential.user, { displayName: cleanName });
      // Send verification email quietly so primary admin email verification can complete
      void sendEmailVerification(credential.user).catch(() => {});

      return await ensureUserProfile(credential.user, {
        name: cleanName,
        department: cleanDept || undefined,
      });
    } finally {
      suppressAuthObserver = false;
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('{"error":')) {
      throw err;
    }
    throw mapFirebaseAuthError(err);
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('Enter your work email address first to receive a password reset link.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

export async function logoutSession(): Promise<void> {
  await signOut(auth);
}

export function isPasswordProviderUser(): boolean {
  const user = auth.currentUser;
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'password');
}

export async function changeMyPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Please sign in again to change your password.');
  }
  if (!isPasswordProviderUser()) {
    throw new Error('Password changes are managed by your Google Account.');
  }
  if (newPassword.length < 8) {
    throw new Error('New password must be at least 8 characters long.');
  }
  try {
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

export async function listTeamUsers(): Promise<User[]> {
  const usersPath = 'users';
  let snapshot;
  try {
    const q = query(collection(db, usersPath), limit(100));
    snapshot = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, usersPath);
  }

  const results: User[] = [];
  for (const docSnap of snapshot.docs) {
    const data = docSnap.data() as {
      uid?: string;
      name?: string;
      role?: UserRole;
      department?: string;
    };
    const uid = data.uid || docSnap.id;
    let email = '';
    try {
      const contactSnap = await getDoc(doc(db, 'users', uid, 'private', 'contact'));
      if (contactSnap.exists()) {
        email = String((contactSnap.data() as { email?: string }).email || '');
      }
    } catch {
      email = '';
    }
    const role: UserRole =
      data.role === 'super_admin' ||
      data.role === 'finance_manager' ||
      data.role === 'sales_executive'
        ? data.role
        : 'sales_executive';

    results.push({
      id: uid,
      name: data.name || 'Workspace User',
      email,
      role,
      department: data.department || defaultDepartmentForRole(role),
    });
  }
  return results;
}

export async function updateTeamUserRole(userId: string, role: UserRole): Promise<User> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      role,
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(doc(db, 'users', userId));
    const contactSnap = await getDoc(doc(db, 'users', userId, 'private', 'contact'));
    const data = (updatedSnap.data() || {}) as { name?: string; department?: string };
    const email = contactSnap.exists()
      ? String((contactSnap.data() as { email?: string }).email || '')
      : '';
    return {
      id: userId,
      name: data.name || 'Workspace User',
      email,
      role,
      department: data.department || defaultDepartmentForRole(role),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTeamUser(userId: string): Promise<void> {
  const path = `users/${userId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', userId, 'private', 'contact'));
    batch.delete(doc(db, 'users', userId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
