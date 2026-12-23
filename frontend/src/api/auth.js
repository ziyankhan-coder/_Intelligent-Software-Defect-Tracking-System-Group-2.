import api from './axios';

export async function loginRequest({ username, password }) {
  const response = await api.post('/auth/login/', { username, password });
  return response.data;
}

export async function registerRequest(payload) {
  const response = await api.post('/auth/register/', payload);
  return response.data;
}

export async function fetchCurrentUser() {
  const response = await api.get('/auth/me/');
  return response.data;
}

export async function fetchUsers(params = {}) {
  const response = await api.get('/auth/users/', { params });
  const data = response.data;
  if (Array.isArray(data)) {
    return data;
  }
  return data?.results || [];
}
