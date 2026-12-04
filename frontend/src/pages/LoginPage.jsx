import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Bug, Eye, EyeOff, Lock, Mail, WifiOff } from 'lucide-react';
import { extractApiError } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { DEMO_CREDENTIALS } from '../mocks/mockData';

function isDemoCredentialMatch(identifier, password) {
  const normalized = identifier.trim().toLowerCase();
  const matchesUser =
    normalized === DEMO_CREDENTIALS.email.toLowerCase() ||
    normalized === DEMO_CREDENTIALS.username.toLowerCase();
  return matchesUser && password === DEMO_CREDENTIALS.password;
}

export default function LoginPage() {
  const { login, enterDemoMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const registeredMessage = location.state?.registeredMessage || '';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isNetworkDown, setIsNetworkDown] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const errors = {};
    const trimmed = identifier.trim();

    if (!trimmed) {
      errors.username = 'Email or username is required.';
    } else if (trimmed.includes('@')) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmed)) {
        errors.username = 'Please enter a valid email address.';
      }
    } else if (trimmed.length < 3) {
      errors.username = 'Username must be at least 3 characters.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleDemoLogin = () => {
    setServerError('');
    setFieldErrors({});
    setIsNetworkDown(false);
    enterDemoMode();
    navigate('/dashboard', { replace: true });
  };

  const handleFillDemoCredentials = () => {
    setServerError('');
    setFieldErrors({});
    setIsNetworkDown(false);
    setIdentifier(DEMO_CREDENTIALS.email);
    setPassword(DEMO_CREDENTIALS.password);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    setIsNetworkDown(false);

    if (!validate()) return;

    if (isDemoCredentialMatch(identifier, password)) {
      handleDemoLogin();
      return;
    }

    setSubmitting(true);
    try {
      await login({ username: identifier.trim(), password });
      navigate('/dashboard', { replace: true });
    } catch (error) {
      const parsed = extractApiError(error, 'Invalid credentials. Please try again.');
      setServerError(parsed.message);
      setFieldErrors((prev) => ({ ...prev, ...parsed.fieldErrors }));
      setIsNetworkDown(Boolean(parsed.isNetworkError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex items-center justify-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-white shadow-sm">
            <Bug className="h-6 w-6 text-blue-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">BugFlow</h1>
            <p className="text-xs font-medium text-slate-500">
              Intelligent Defect Tracking Platform
            </p>
          </div>
        </div>
        <h2 className="mt-6 text-center text-xl font-semibold text-slate-900">
          Sign in to your account
        </h2>
        <p className="mt-1.5 text-center text-sm text-slate-600">
          Enter your credentials to access your team workspace
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-8 shadow-sm sm:px-8">
          {registeredMessage && (
            <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {registeredMessage}
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          {isNetworkDown && (
            <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <div className="flex items-start gap-2.5">
                <WifiOff className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <p className="font-semibold">Backend server not reachable</p>
                  <p className="mt-1 text-xs text-amber-800">
                    Start the Django server on port 8000, or use Offline Demo Mode below with temporary mock data.
                  </p>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-sm font-medium text-slate-700"
              >
                Email or Username
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-identifier"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (fieldErrors.username) {
                      setFieldErrors((prev) => ({ ...prev, username: '' }));
                    }
                  }}
                  placeholder="ramya@bugflow.dev or dev1"
                  className={`block w-full rounded-lg border py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    fieldErrors.username
                      ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                  }`}
                />
              </div>
              {fieldErrors.username && (
                <p className="mt-1.5 text-xs font-medium text-red-600">
                  {fieldErrors.username}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: '' }));
                    }
                  }}
                  placeholder="Enter your password"
                  className={`block w-full rounded-lg border py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    fieldErrors.password
                      ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1.5 text-xs font-medium text-red-600">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          {/* Temporary Offline Demo Mode */}
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Offline Demo Mode
              </p>
              <button
                type="button"
                onClick={handleFillDemoCredentials}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Use Demo Credentials
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Temporary demo account:{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-800 border border-slate-200">
                {DEMO_CREDENTIALS.email}
              </code>{' '}
              /{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-800 border border-slate-200">
                {DEMO_CREDENTIALS.password}
              </code>
            </p>
            <button
              type="button"
              onClick={handleDemoLogin}
              className="mt-3 flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-100"
            >
              Continue in Offline Demo Mode
            </button>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
            Don&apos;t have an account?{' '}
            <Link
              to="/register"
              className="font-semibold text-blue-600 hover:text-blue-700"
            >
              Create an account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
