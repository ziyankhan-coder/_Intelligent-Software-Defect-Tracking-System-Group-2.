import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function SessionLoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
        <p className="text-sm font-medium text-slate-600">Verifying session...</p>
      </div>
    </div>
  );
}

export function ProtectedRoute({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();

  if (initializing) {
    return <SessionLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

/** Sends users whose role is in `deny` back to the dashboard (e.g. the CI/CD page for the USER role). */
export function RoleRestrictedRoute({ deny = [], children }) {
  const { user, initializing } = useAuth();

  if (initializing) {
    return <SessionLoadingScreen />;
  }

  if (deny.includes(user?.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export function PublicOnlyRoute({ children }) {
  const { isAuthenticated, initializing } = useAuth();

  if (initializing) {
    return <SessionLoadingScreen />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export function RootRedirect() {
  const { isAuthenticated, initializing } = useAuth();

  if (initializing) {
    return <SessionLoadingScreen />;
  }

  return <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />;
}
