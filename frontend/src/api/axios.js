import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 8000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const TOKEN_STORAGE_KEYS = {
  ACCESS: 'access_token',
  REFRESH: 'refresh_token',
  USER: 'bugflow_user',
  DEMO_MODE: 'bugflow_demo_mode',
};

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_STORAGE_KEYS.ACCESS);
  localStorage.removeItem(TOKEN_STORAGE_KEYS.REFRESH);
  localStorage.removeItem(TOKEN_STORAGE_KEYS.USER);
  localStorage.removeItem(TOKEN_STORAGE_KEYS.DEMO_MODE);
  sessionStorage.removeItem(TOKEN_STORAGE_KEYS.ACCESS);
  sessionStorage.removeItem(TOKEN_STORAGE_KEYS.USER);
  sessionStorage.removeItem(TOKEN_STORAGE_KEYS.DEMO_MODE);
}

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEYS.ACCESS);
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const isUnauthorized = error.response?.status === 401;
    const isAuthEndpoint =
      originalRequest?.url?.includes('/auth/login/') ||
      originalRequest?.url?.includes('/auth/register/') ||
      originalRequest?.url?.includes('/auth/token/refresh/');

    if (isUnauthorized && !originalRequest?._retry && !isAuthEndpoint) {
      const refreshToken = localStorage.getItem(TOKEN_STORAGE_KEYS.REFRESH);
      const isDemoSession =
        sessionStorage.getItem(TOKEN_STORAGE_KEYS.DEMO_MODE) === 'true' ||
        localStorage.getItem(TOKEN_STORAGE_KEYS.DEMO_MODE) === 'true';
      if (refreshToken && !isDemoSession) {
        originalRequest._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = axios
              .post(`${API_BASE_URL}/auth/token/refresh/`, {
                refresh: refreshToken,
              })
              .finally(() => {
                refreshPromise = null;
              });
          }
          const refreshRes = await refreshPromise;
          const newAccess = refreshRes.data?.access;
          if (newAccess) {
            localStorage.setItem(TOKEN_STORAGE_KEYS.ACCESS, newAccess);
            if (refreshRes.data?.refresh) {
              localStorage.setItem(TOKEN_STORAGE_KEYS.REFRESH, refreshRes.data.refresh);
            }
            originalRequest.headers.Authorization = `Bearer ${newAccess}`;
            return api(originalRequest);
          }
        } catch {
          clearStoredAuth();
          window.dispatchEvent(new CustomEvent('bugflow:auth-expired'));
        }
      }
    }

    return Promise.reject(error);
  }
);

export function isBackendUnavailableError(error) {
  if (!error) return false;
  return (
    !error.response ||
    error.code === 'ERR_NETWORK' ||
    error.code === 'ECONNABORTED'
  );
}

export function extractApiError(error, fallbackMessage = 'An unexpected error occurred.') {
  if (!error) return { message: fallbackMessage, fieldErrors: {} };

  if (isBackendUnavailableError(error)) {
    return {
      message: 'Unable to reach the BugFlow backend server at ' + API_BASE_URL + '.',
      fieldErrors: {},
      isNetworkError: true,
    };
  }

  const data = error.response?.data;
  if (!data) {
    return { message: fallbackMessage, fieldErrors: {} };
  }

  if (typeof data === 'string') {
    return { message: data, fieldErrors: {} };
  }

  if (typeof data.detail === 'string') {
    return { message: data.detail, fieldErrors: {} };
  }

  if (typeof data.message === 'string') {
    return { message: data.message, fieldErrors: {} };
  }

  const fieldErrors = {};
  const messages = [];

  Object.entries(data).forEach(([key, value]) => {
    const text = Array.isArray(value) ? value.join(' ') : String(value);
    if (key === 'non_field_errors') {
      messages.push(text);
    } else {
      fieldErrors[key] = text;
      messages.push(`${key}: ${text}`);
    }
  });

  return {
    message: messages[0] || fallbackMessage,
    fieldErrors,
  };
}

export default api;
