import { User, UserRole } from '../types';

export interface AuthStatus {
  hasUsers: boolean;
  envAdminConfigured: boolean;
  requiresSetup: boolean;
  adminEmailHint: string;
}

// Keep session token strictly in JS memory (never localStorage or sessionStorage)
let inMemoryAccessToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedCallback = handler;
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (inMemoryAccessToken) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }
  const response = await fetch(input, { ...init, headers });
  if (response.status === 401 && inMemoryAccessToken) {
    inMemoryAccessToken = null;
    if (onUnauthorizedCallback) onUnauthorizedCallback();
  }
  return response;
}

async function readJson<T>(response: Response): Promise<T & { error?: string }> {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    if (response.status === 404 || response.status === 405) {
      return {
        error: `Authentication API is unavailable on this deployment (HTTP ${response.status}). Make sure the backend server is deployed.`,
      } as T & { error?: string };
    }
    if (response.status >= 500) {
      return {
        error: `Server error while reaching authentication service (HTTP ${response.status}). Please try again shortly.`,
      } as T & { error?: string };
    }
    return {
      error: 'Unexpected non-JSON response from authentication server. Please verify backend deployment.',
    } as T & { error?: string };
  }
  return (await response.json().catch(() => ({}))) as T & { error?: string };
}

async function safeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new Error('Unable to reach the authentication server. Check your connection or deployment status.');
  }
}

export async function getAuthStatus(): Promise<AuthStatus> {
  const res = await safeFetch('/api/auth/status', { cache: 'no-store' });
  const data = await readJson<AuthStatus>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Unable to check authentication status.');
  }
  return {
    hasUsers: Boolean(data.hasUsers),
    envAdminConfigured: Boolean(data.envAdminConfigured),
    requiresSetup: Boolean(data.requiresSetup),
    adminEmailHint: data.adminEmailHint || '',
  };
}

export async function bootstrapAdmin(params: {
  name: string;
  email: string;
  password: string;
}): Promise<User> {
  const res = await safeFetch('/api/auth/bootstrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await readJson<{ token?: string; user?: User }>(res);
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Admin setup failed.');
  }
  setAccessToken(data.token);
  return data.user;
}

export async function loginWithCredentials(email: string, password: string): Promise<User> {
  const res = await safeFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await readJson<{ token?: string; user?: User }>(res);
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || (res.status >= 500 ? `Server error (HTTP ${res.status}). Please try again.` : 'Invalid email or password.'));
  }
  setAccessToken(data.token);
  return data.user;
}

export async function signupAccount(params: {
  name: string;
  email: string;
  password: string;
  department?: string;
}): Promise<User> {
  const res = await safeFetch('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await readJson<{ token?: string; user?: User }>(res);
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || (res.status >= 500 ? `Server error (HTTP ${res.status}). Please try again.` : 'Could not create account.'));
  }
  setAccessToken(data.token);
  return data.user;
}

export async function logoutSession(): Promise<void> {
  try {
    if (inMemoryAccessToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${inMemoryAccessToken}` },
      });
    }
  } finally {
    setAccessToken(null);
  }
}

export async function changeMyPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const res = await authFetch('/api/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await readJson<{ ok?: boolean }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Failed to update password.');
  }
}

export async function listTeamUsers(): Promise<User[]> {
  const res = await authFetch('/api/auth/users');
  const data = await readJson<{ users?: User[] }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load team accounts.');
  }
  return Array.isArray(data.users) ? data.users : [];
}

export async function createTeamUser(params: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  department?: string;
}): Promise<User> {
  const res = await authFetch('/api/auth/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await readJson<{ user?: User }>(res);
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to create team account.');
  }
  return data.user;
}

export async function updateTeamUserRole(userId: string, role: UserRole): Promise<User> {
  const res = await authFetch(`/api/auth/users/${encodeURIComponent(userId)}/role`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
  });
  const data = await readJson<{ user?: User }>(res);
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to update user role.');
  }
  return data.user;
}

export async function deleteTeamUser(userId: string): Promise<void> {
  const res = await authFetch(`/api/auth/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
  const data = await readJson<{ ok?: boolean }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Failed to delete user account.');
  }
}
