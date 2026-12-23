import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Briefcase,
  Bug,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  WifiOff,
} from 'lucide-react';
import { extractApiError } from '../api/axios';
import { USER_ROLES } from '../constants/issueOptions';
import { useAuth } from '../context/AuthContext';

function deriveUsername(email, fullName) {
  const emailPrefix = email.split('@')[0]?.replace(/[^a-zA-Z0-9_.-]/g, '');
  if (emailPrefix && emailPrefix.length >= 3) {
    return emailPrefix.toLowerCase();
  }
  return fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function splitName(fullName) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    first_name: parts[0] || '',
    last_name: parts.slice(1).join(' '),
  };
}

export default function RegisterPage() {
  const { register, enterDemoMode } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    username: '',
    email: '',
    role: 'DEVELOPER',
    password: '',
    password_confirm: '',
  });
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isNetworkDown, setIsNetworkDown] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const updateField = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (!usernameEdited && (field === 'email' || field === 'name')) {
        next.username = deriveUsername(
          field === 'email' ? value : prev.email,
          field === 'name' ? value : prev.name
        );
      }
      return next;
    });
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const validate = () => {
    const errors = {};
    if (!form.name.trim() || form.name.trim().length < 2) {
      errors.name = 'Full name must be at least 2 characters.';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!form.email.trim()) {
      errors.email = 'Email address is required.';
    } else if (!emailRegex.test(form.email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }

    if (!form.username.trim() || form.username.trim().length < 3) {
      errors.username = 'Username must be at least 3 characters.';
    } else if (!/^[a-zA-Z0-9_@+.-]+$/.test(form.username.trim())) {
      errors.username = 'Username may only contain letters, digits, and @/./+/-/_.';
    }

    if (!form.role) {
      errors.role = 'Please select a role.';
    }

    if (!form.password) {
      errors.password = 'Password is required.';
    } else if (form.password.length < 6) {
      errors.password = 'Password must be at least 6 characters.';
    }

    if (!form.password_confirm) {
      errors.password_confirm = 'Please confirm your password.';
    } else if (form.password !== form.password_confirm) {
      errors.password_confirm = 'Passwords do not match.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    setIsNetworkDown(false);

    if (!validate()) return;

    const { first_name, last_name } = splitName(form.name);
    const payload = {
      username: form.username.trim(),
      email: form.email.trim(),
      password: form.password,
      password_confirm: form.password_confirm,
      first_name,
      last_name,
      role: form.role,
    };

    setSubmitting(true);
    try {
      const response = await register(payload);
      const createdUsername = response?.user?.username || payload.username;
      const assignedRole = response?.user?.role_display || 'Developer';
      navigate('/login', {
        replace: true,
        state: {
          registeredMessage: `Account created for username "${createdUsername}" (${assignedRole}). Sign in using your username and password.`,
        },
      });
    } catch (error) {
      const parsed = extractApiError(error, 'Registration failed. Please review your details.');
      setServerError(parsed.message);
      setFieldErrors((prev) => ({ ...prev, ...parsed.fieldErrors }));
      setIsNetworkDown(Boolean(parsed.isNetworkError));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoFallback = () => {
    const { first_name, last_name } = splitName(form.name || 'Demo User');
    enterDemoMode({
      id: 99,
      username: form.username.trim() || 'demo_user',
      email: form.email.trim() || 'demo@bugflow.test',
      first_name: first_name || 'Demo',
      last_name: last_name || 'User',
      role: form.role || 'DEVELOPER',
      role_display:
        USER_ROLES.find((r) => r.value === form.role)?.label || 'Developer',
    });
    navigate('/dashboard', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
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
          Create your BugFlow account
        </h2>
        <p className="mt-1.5 text-center text-sm text-slate-600">
          Join your engineering and QA team workspace
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-8 shadow-sm sm:px-8">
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
                    Registration requires the Django API, or you can preview the dashboard in offline demo mode.
                  </p>
                  <button
                    type="button"
                    onClick={handleDemoFallback}
                    className="mt-3 inline-flex items-center rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    Open Offline Demo Mode
                  </button>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Full Name */}
            <div>
              <label
                htmlFor="reg-name"
                className="block text-sm font-medium text-slate-700"
              >
                Full Name
              </label>
              <div className="relative mt-1.5">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="Ramya Krishnan"
                  className={`block w-full rounded-lg border py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    fieldErrors.name
                      ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                  }`}
                />
              </div>
              {fieldErrors.name && (
                <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.name}</p>
              )}
            </div>

            {/* Email */}
            <div>
              <label
                htmlFor="reg-email"
                className="block text-sm font-medium text-slate-700"
              >
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="ramya@bugflow.dev"
                  className={`block w-full rounded-lg border py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    fieldErrors.email
                      ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.email}</p>
              )}
            </div>

            {/* Username (required by Django auth backend) + Role */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-username"
                  className="block text-sm font-medium text-slate-700"
                >
                  Username
                </label>
                <input
                  id="reg-username"
                  type="text"
                  value={form.username}
                  onChange={(e) => {
                    setUsernameEdited(true);
                    updateField('username', e.target.value);
                  }}
                  placeholder="ramya"
                  className={`mt-1.5 block w-full rounded-lg border px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    fieldErrors.username
                      ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                  }`}
                />
                {fieldErrors.username && (
                  <p className="mt-1 text-xs font-medium text-red-600">
                    {fieldErrors.username}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-role"
                  className="block text-sm font-medium text-slate-700"
                >
                  Role
                </label>
                <div className="relative mt-1.5">
                  <Briefcase className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <select
                    id="reg-role"
                    value={form.role}
                    onChange={(e) => updateField('role', e.target.value)}
                    className={`block w-full rounded-lg border bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                      fieldErrors.role
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                        : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                    }`}
                  >
                    {USER_ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                {fieldErrors.role && (
                  <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.role}</p>
                )}
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="reg-password"
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => updateField('password', e.target.value)}
                  placeholder="Minimum 6 characters"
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
                <p className="mt-1 text-xs font-medium text-red-600">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {/* Confirm Password */}
            <div>
              <label
                htmlFor="reg-password-confirm"
                className="block text-sm font-medium text-slate-700"
              >
                Confirm Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  value={form.password_confirm}
                  onChange={(e) => updateField('password_confirm', e.target.value)}
                  placeholder="Re-enter password"
                  className={`block w-full rounded-lg border py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    fieldErrors.password_confirm
                      ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                  }`}
                />
              </div>
              {fieldErrors.password_confirm && (
                <p className="mt-1 text-xs font-medium text-red-600">
                  {fieldErrors.password_confirm}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-blue-600 hover:text-blue-700"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
