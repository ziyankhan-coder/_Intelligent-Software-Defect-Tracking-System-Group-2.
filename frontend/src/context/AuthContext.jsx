import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  TOKEN_STORAGE_KEYS,
  clearStoredAuth,
  isBackendUnavailableError,
} from '../api/axios';
import { fetchCurrentUser, loginRequest, registerRequest } from '../api/auth';
import { MOCK_USERS } from '../mocks/mockData';

const AuthContext = createContext(null);

function cleanStaleDemoLocalStorage() {
  if (
    localStorage.getItem(TOKEN_STORAGE_KEYS.DEMO_MODE) === 'true' ||
    localStorage.getItem(TOKEN_STORAGE_KEYS.ACCESS) === 'demo-temporary-token'
  ) {
    localStorage.removeItem(TOKEN_STORAGE_KEYS.ACCESS);
    localStorage.removeItem(TOKEN_STORAGE_KEYS.REFRESH);
    localStorage.removeItem(TOKEN_STORAGE_KEYS.USER);
    localStorage.removeItem(TOKEN_STORAGE_KEYS.DEMO_MODE);
  }
}

function readInitialAuthState() {
  cleanStaleDemoLocalStorage();

  const isSessionDemo = sessionStorage.getItem(TOKEN_STORAGE_KEYS.DEMO_MODE) === 'true';
  if (isSessionDemo) {
    try {
      const rawDemoUser = sessionStorage.getItem(TOKEN_STORAGE_KEYS.USER);
      return {
        user: rawDemoUser ? JSON.parse(rawDemoUser) : MOCK_USERS[3],
        token: sessionStorage.getItem(TOKEN_STORAGE_KEYS.ACCESS) || 'demo-temporary-token',
        isDemoMode: true,
      };
    } catch {
      return { user: MOCK_USERS[3], token: 'demo-temporary-token', isDemoMode: true };
    }
  }

  let storedUser = null;
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEYS.USER);
    storedUser = raw ? JSON.parse(raw) : null;
  } catch {
    storedUser = null;
  }

  return {
    user: storedUser,
    token: localStorage.getItem(TOKEN_STORAGE_KEYS.ACCESS),
    isDemoMode: false,
  };
}

export function AuthProvider({ children }) {
  const initialRef = useRef(null);
  if (!initialRef.current) {
    initialRef.current = readInitialAuthState();
  }

  const [user, setUser] = useState(initialRef.current.user);
  const [token, setToken] = useState(initialRef.current.token);
  const [isDemoMode, setIsDemoMode] = useState(initialRef.current.isDemoMode);
  const [initializing, setInitializing] = useState(true);
  const skipNextVerifyRef = useRef(false);

  const logout = useCallback(() => {
    clearStoredAuth();
    setToken(null);
    setUser(null);
    setIsDemoMode(false);
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => {
      logout();
    };
    window.addEventListener('bugflow:auth-expired', handleAuthExpired);
    return () => window.removeEventListener('bugflow:auth-expired', handleAuthExpired);
  }, [logout]);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      if (skipNextVerifyRef.current) {
        skipNextVerifyRef.current = false;
        if (active) setInitializing(false);
        return;
      }

      if (!token) {
        if (active) setInitializing(false);
        return;
      }

      if (isDemoMode) {
        if (!user && active) {
          setUser(MOCK_USERS[3]);
        }
        if (active) setInitializing(false);
        return;
      }

      try {
        const profile = await fetchCurrentUser();
        if (active) {
          setUser(profile);
          localStorage.setItem(TOKEN_STORAGE_KEYS.USER, JSON.stringify(profile));
        }
      } catch (error) {
        if (active && !isBackendUnavailableError(error)) {
          logout();
        }
      } finally {
        if (active) setInitializing(false);
      }
    }

    verifySession();
    return () => {
      active = false;
    };
  }, [token, isDemoMode, logout]); // eslint-disable-line react-hooks/exhaustive-deps

  const login = useCallback(async ({ username, password }) => {
    const data = await loginRequest({ username, password });
    localStorage.setItem(TOKEN_STORAGE_KEYS.ACCESS, data.access);
    if (data.refresh) {
      localStorage.setItem(TOKEN_STORAGE_KEYS.REFRESH, data.refresh);
    }
    localStorage.removeItem(TOKEN_STORAGE_KEYS.DEMO_MODE);

    let profile = data.user;
    if (!profile) {
      profile = await fetchCurrentUser();
    }

    localStorage.setItem(TOKEN_STORAGE_KEYS.USER, JSON.stringify(profile));
    skipNextVerifyRef.current = true;
    setToken(data.access);
    setUser(profile);
    setIsDemoMode(false);
    return profile;
  }, []);

  const register = useCallback(async (payload) => {
    return registerRequest(payload);
  }, []);

  const enterDemoMode = useCallback((customUser = null) => {
    const demoUser = customUser || MOCK_USERS[3];
    clearStoredAuth();
    sessionStorage.setItem(TOKEN_STORAGE_KEYS.ACCESS, 'demo-temporary-token');
    sessionStorage.setItem(TOKEN_STORAGE_KEYS.USER, JSON.stringify(demoUser));
    sessionStorage.setItem(TOKEN_STORAGE_KEYS.DEMO_MODE, 'true');
    skipNextVerifyRef.current = true;
    setToken('demo-temporary-token');
    setUser(demoUser);
    setIsDemoMode(true);
    setInitializing(false);
    return demoUser;
  }, []);

  const value = {
    user,
    token,
    isAuthenticated: Boolean(token && user && user.username),
    isDemoMode,
    initializing,
    login,
    register,
    logout,
    enterDemoMode,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
