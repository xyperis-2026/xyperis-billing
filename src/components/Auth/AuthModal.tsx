import React, { useState, useEffect } from 'react';
import {
  Shield,
  Lock,
  Mail,
  X,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Users,
  UserPlus,
  Trash2,
  KeyRound,
  LogOut,
  User as UserIcon,
  Building2,
} from 'lucide-react';
import { User, UserRole } from '../../types';
import {
  PRIMARY_ADMIN_EMAIL,
  loginWithGoogle,
  loginWithCredentials,
  signupAccount,
  sendPasswordReset,
  isPasswordProviderUser,
  changeMyPassword,
  listTeamUsers,
  updateTeamUserRole,
  deleteTeamUser,
} from '../../services/authClient';

interface AuthGateProps {
  companyName: string;
  onAuthenticated: (user: User) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  finance_manager: 'Finance Manager',
  sales_executive: 'Sales Executive',
};

const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
    />
  </svg>
);

export const AuthGate: React.FC<AuthGateProps> = ({ companyName, onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');

  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isSignupMode = mode === 'signup';

  const switchMode = (nextMode: 'login' | 'signup') => {
    setMode(nextMode);
    setError('');
    setNotice('');
    setPassword('');
    setConfirmPassword('');
  };

  const handleGoogleLogin = async () => {
    setError('');
    setNotice('');
    setGoogleLoading(true);
    try {
      const user = await loginWithGoogle();
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError('');
    setNotice('');
    if (!email.trim()) {
      setError('Enter your work email above, then click Forgot password.');
      return;
    }
    setResetLoading(true);
    try {
      await sendPasswordReset(email);
      setNotice('Password reset link sent. Please check your inbox and spam folder.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    if (isSignupMode) {
      if (name.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isSignupMode) {
        const user = await signupAccount({
          name: name.trim(),
          email: cleanEmail,
          password,
          department: department.trim() || undefined,
        });
        onAuthenticated(user);
      } else {
        const user = await loginWithCredentials(cleanEmail, password);
        onAuthenticated(user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        {/* Top Brand Header */}
        <div className="px-4 sm:px-6 pt-6 sm:pt-7 pb-4 sm:pb-5 border-b border-slate-100 dark:border-slate-800 text-center">
          <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-bold text-lg flex items-center justify-center mx-auto shadow-xs">
            {(companyName || 'X').charAt(0)}
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight mt-3">
            {isSignupMode ? 'Create New Account' : 'Sign In'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {companyName || 'XYPERIS TECH PRIVATE LIMITED'} · Innovate. Integrate. Ascend.
          </p>
        </div>

        {/* Mode Switcher (Login | Sign Up) */}
        <div className="px-4 sm:px-6 pt-4">
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => switchMode('signup')}
              className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                mode === 'signup'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Sign Up
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4">
          {/* Google Sign-In / Sign-Up (works immediately on all deployments) */}
          <button
            type="button"
            onClick={() => void handleGoogleLogin()}
            disabled={googleLoading || submitting || resetLoading}
            className="w-full py-2.5 px-4 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/70 border border-slate-300 dark:border-slate-700 disabled:opacity-60 rounded-lg shadow-2xs transition-colors flex items-center justify-center gap-2.5"
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            ) : (
              <GoogleIcon className="w-4 h-4 shrink-0" />
            )}
            <span>
              {googleLoading
                ? 'Connecting Google...'
                : isSignupMode
                  ? 'Sign up with Google'
                  : 'Continue with Google'}
            </span>
          </button>

          <div className="relative flex items-center justify-center">
            <div className="w-full border-t border-slate-200 dark:border-slate-800" />
            <span className="bg-white dark:bg-slate-900 px-3 text-[10px] uppercase tracking-wider text-slate-400 shrink-0 absolute">
              Or use email
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 text-xs pt-1">
            {isSignupMode && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                New accounts start with <strong className="text-slate-800 dark:text-white">Sales Executive</strong> access (Dashboard, Clients, Packages & Quotations). A Super Admin can upgrade your role anytime.
              </div>
            )}

            {isSignupMode && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            {isSignupMode && (
              <div>
                <label
                  htmlFor="auth-department"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Department <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-department"
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    autoComplete="organization-title"
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="auth-password"
                  className="block font-medium text-slate-700 dark:text-slate-300"
                >
                  Password
                </label>
                {!isSignupMode && (
                  <button
                    type="button"
                    onClick={() => void handleForgotPassword()}
                    disabled={resetLoading}
                    className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-60"
                  >
                    {resetLoading ? 'Sending...' : 'Forgot password?'}
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSignupMode ? 'Minimum 8 characters' : 'Enter your password'}
                  autoComplete={isSignupMode ? 'new-password' : 'current-password'}
                  className="w-full pl-9 pr-9 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isSignupMode && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>
            )}

            {notice && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-200 text-[11px] leading-relaxed">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-[11px] leading-relaxed">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || googleLoading}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-60 rounded-lg shadow-xs transition-colors flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{isSignupMode ? 'Creating Account...' : 'Signing In...'}</span>
                </>
              ) : (
                <>
                  {isSignupMode ? (
                    <UserPlus className="w-3.5 h-3.5" />
                  ) : (
                    <Shield className="w-3.5 h-3.5" />
                  )}
                  <span>{isSignupMode ? 'Create Account' : 'Sign In Securely'}</span>
                </>
              )}
            </button>

            <p className="text-center text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              {mode === 'login' ? (
                <>
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Create new account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </p>
          </form>
        </div>

        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
          <span>Cloud-verified role access</span>
          <span className="font-mono">XYPERIS TECH PRIVATE LIMITED</span>
        </div>
      </div>
    </div>
  );
};

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  onSignOut: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onSignOut,
}) => {
  const isSuperAdmin = currentUser.role === 'super_admin';
  const [activeTab, setActiveTab] = useState<'account' | 'team'>(
    isSuperAdmin ? 'team' : 'account'
  );

  // Team management state (super_admin only)
  const [teamUsers, setTeamUsers] = useState<User[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [confirmNextPassword, setConfirmNextPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setSuccess('');
    setActiveTab(currentUser.role === 'super_admin' ? 'team' : 'account');
    if (currentUser.role === 'super_admin') {
      void loadTeam();
    }
  }, [isOpen, currentUser.role]);

  const loadTeam = async () => {
    setLoadingTeam(true);
    try {
      const users = await listTeamUsers();
      setTeamUsers(users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load team accounts.');
    } finally {
      setLoadingTeam(false);
    }
  };

  if (!isOpen) return null;

  const handleRoleChange = async (user: User, nextRole: UserRole) => {
    setError('');
    setSuccess('');
    try {
      const updated = await updateTeamUserRole(user.id, nextRole);
      setTeamUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setSuccess(`Updated ${updated.name} to ${ROLE_LABELS[updated.role]}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const handleRemoveUser = async (user: User) => {
    setError('');
    setSuccess('');
    try {
      await deleteTeamUser(user.id);
      setTeamUsers((prev) => prev.filter((u) => u.id !== user.id));
      setSuccess(`Removed access for ${user.name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove user.');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (nextPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (nextPassword !== confirmNextPassword) {
      setError('New passwords do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      await changeMyPassword(currentPassword, nextPassword);
      setCurrentPassword('');
      setNextPassword('');
      setConfirmNextPassword('');
      setSuccess('Password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const canChangePassword = isPasswordProviderUser();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden text-xs">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center text-white">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Account & Authorization
              </h3>
              <p className="text-[11px] text-slate-500">
                Signed in as {currentUser.name} ({ROLE_LABELS[currentUser.role]})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('team');
                setError('');
                setSuccess('');
              }}
              className={`pb-2.5 px-1 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
                activeTab === 'team'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Team Access
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setActiveTab('account');
              setError('');
              setSuccess('');
            }}
            className={`pb-2.5 px-1 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'account'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            My Account
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-[11px]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-200 text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          {activeTab === 'team' && isSuperAdmin && (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Authorized Team Members
                </p>
                {loadingTeam ? (
                  <div className="py-4 flex items-center gap-2 text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading accounts...</span>
                  </div>
                ) : teamUsers.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No team profiles found yet.</p>
                ) : (
                  <div className="space-y-2">
                    {teamUsers.map((usr) => {
                      const isSelf = usr.id === currentUser.id;
                      const isPrimary =
                        usr.email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
                      return (
                        <div
                          key={usr.id}
                          className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-900 dark:text-white truncate">
                                {usr.name}
                              </span>
                              {isSelf && (
                                <span className="text-[9px] px-1.5 py-0.5 bg-blue-600 text-white rounded">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-500 font-mono truncate">
                              {usr.email || usr.department}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {isSelf || isPrimary ? (
                              <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                                {ROLE_LABELS[usr.role]}
                              </span>
                            ) : (
                              <select
                                aria-label={`Role for ${usr.name}`}
                                value={usr.role}
                                onChange={(e) =>
                                  void handleRoleChange(usr, e.target.value as UserRole)
                                }
                                className="text-[10px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                              >
                                <option value="sales_executive">Sales Executive</option>
                                <option value="finance_manager">Finance Manager</option>
                                <option value="super_admin">Super Admin</option>
                              </select>
                            )}
                            {!isSelf && !isPrimary && (
                              <button
                                type="button"
                                onClick={() => void handleRemoveUser(usr)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                title="Revoke access"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                Ask new team members to sign in with Google or create an account on the Sign Up tab. They will appear above with <strong>Sales Executive</strong> access, and you can upgrade their role anytime.
              </div>
            </div>
          )}

          {activeTab === 'account' && (
            <div className="space-y-4">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">{currentUser.name}</p>
                <p className="text-[11px] font-mono text-slate-500">{currentUser.email}</p>
                <p className="text-[11px] text-slate-500">
                  Role:{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {ROLE_LABELS[currentUser.role]}
                  </span>{' '}
                  · {currentUser.department}
                </p>
              </div>

              {!canChangePassword ? (
                <p className="text-[11px] text-slate-500">
                  You signed in with Google. Password and 2-step verification are managed securely in your Google Account.
                </p>
              ) : (
                <form onSubmit={handlePasswordChange} className="space-y-3">
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">
                      Current Password
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">
                      New Password (minimum 8 characters)
                    </label>
                    <input
                      type="password"
                      required
                      value={nextPassword}
                      onChange={(e) => setNextPassword(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      value={confirmNextPassword}
                      onChange={(e) => setConfirmNextPassword(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5"
                  >
                    {changingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Update Password
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSignOut();
            }}
            className="text-rose-600 hover:text-rose-700 font-semibold inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded-lg font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
