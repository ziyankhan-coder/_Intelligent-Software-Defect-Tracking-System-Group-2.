import api, { isBackendUnavailableError } from './axios';
import {
  MOCK_PROJECTS,
  MOCK_USERS,
  addMockIssue,
  getMockIssues,
  getMockSummary,
  updateMockIssue,
} from '../mocks/mockData';

function normalizePaginated(data, page = 1, pageSize = 10) {
  if (Array.isArray(data)) {
    return {
      results: data,
      count: data.length,
      next: null,
      previous: null,
      page,
      pageSize,
    };
  }
  return {
    results: data?.results || [],
    count: data?.count ?? (data?.results?.length || 0),
    next: data?.next || null,
    previous: data?.previous || null,
    page,
    pageSize,
  };
}

function filterMockIssues(params = {}) {
  const search = (params.search || '').trim().toLowerCase();
  const status = params.status || '';
  const severity = params.severity || '';
  const page = Number(params.page) || 1;
  const pageSize = Number(params.page_size) || 10;

  let filtered = getMockIssues();

  if (status) {
    filtered = filtered.filter((item) => item.status === status);
  }
  if (severity) {
    filtered = filtered.filter((item) => item.severity === severity);
  }
  if (search) {
    filtered = filtered.filter((item) => {
      const ticketKey = `${item.project_key}-${item.id}`.toLowerCase();
      const assigneeName = item.assignee_detail
        ? `${item.assignee_detail.first_name} ${item.assignee_detail.last_name} ${item.assignee_detail.username}`.toLowerCase()
        : '';
      return (
        ticketKey.includes(search) ||
        String(item.id) === search ||
        item.title.toLowerCase().includes(search) ||
        (item.module || '').toLowerCase().includes(search) ||
        (item.description || '').toLowerCase().includes(search) ||
        assigneeName.includes(search)
      );
    });
  }

  const start = (page - 1) * pageSize;
  const paged = filtered.slice(start, start + pageSize);

  return {
    results: paged,
    count: filtered.length,
    next: start + pageSize < filtered.length ? `?page=${page + 1}` : null,
    previous: page > 1 ? `?page=${page - 1}` : null,
    page,
    pageSize,
  };
}

export async function getDashboardSummary({ isDemoMode = false, project } = {}) {
  if (isDemoMode) {
    return { data: getMockSummary(), isMock: true };
  }

  try {
    const params = project ? { project } : {};
    const response = await api.get('/bugs/summary/', { params });
    return { data: response.data, isMock: false };
  } catch (error) {
    if (isBackendUnavailableError(error)) {
      return { data: getMockSummary(), isMock: true };
    }
    throw error;
  }
}

export async function getIssues({ isDemoMode = false, params = {} } = {}) {
  const page = Number(params.page) || 1;
  const pageSize = Number(params.page_size) || 10;

  if (isDemoMode) {
    return { data: filterMockIssues(params), isMock: true };
  }

  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );

  try {
    const response = await api.get('/bugs/', { params: cleanParams });
    return { data: normalizePaginated(response.data, page, pageSize), isMock: false };
  } catch (error) {
    if (isBackendUnavailableError(error)) {
      return { data: filterMockIssues(params), isMock: true };
    }
    throw error;
  }
}

export async function getIssueById({ isDemoMode = false, id } = {}) {
  if (isDemoMode) {
    const found = getMockIssues().find((item) => item.id === Number(id));
    return { data: found || null, isMock: true };
  }

  try {
    const response = await api.get(`/bugs/${id}/`);
    return { data: response.data, isMock: false };
  } catch (error) {
    if (isBackendUnavailableError(error)) {
      const found = getMockIssues().find((item) => item.id === Number(id));
      return { data: found || null, isMock: true };
    }
    throw error;
  }
}

export async function createIssue({ isDemoMode = false, payload, currentUser } = {}) {
  if (isDemoMode) {
    const created = addMockIssue(payload, currentUser);
    return { data: created, isMock: true };
  }

  try {
    const response = await api.post('/bugs/', payload);
    return { data: response.data, isMock: false };
  } catch (error) {
    if (isBackendUnavailableError(error)) {
      const created = addMockIssue(payload, currentUser);
      return { data: created, isMock: true };
    }
    throw error;
  }
}

export async function getProjects({ isDemoMode = false } = {}) {
  if (isDemoMode) {
    return { data: MOCK_PROJECTS, isMock: true };
  }

  try {
    const list = [];
    let page = 1;
    let hasNext = true;
    while (hasNext) {
      const { data } = await api.get('/projects/', { params: { page } });
      if (Array.isArray(data)) return { data, isMock: false };
      list.push(...(data?.results || []));
      hasNext = Boolean(data?.next);
      page += 1;
    }
    return { data: list, isMock: false };
  } catch (error) {
    if (isBackendUnavailableError(error)) {
      return { data: MOCK_PROJECTS, isMock: true };
    }
    throw error;
  }
}

export async function getAssignableUsers({ isDemoMode = false, projectId } = {}) {
  if (isDemoMode) {
    return { data: MOCK_USERS, isMock: true };
  }

  try {
    if (projectId) {
      const membersRes = await api.get(`/projects/${projectId}/members/`);
      const memberships = Array.isArray(membersRes.data)
        ? membersRes.data
        : membersRes.data?.results || [];
      const memberUsers = memberships.map((m) => m.user).filter(Boolean);
      if (memberUsers.length > 0) {
        return { data: memberUsers, isMock: false };
      }
    }

    const usersRes = await api.get('/auth/users/');
    const data = usersRes.data;
    const list = Array.isArray(data) ? data : data?.results || [];
    return { data: list, isMock: false };
  } catch (error) {
    if (isBackendUnavailableError(error)) {
      return { data: MOCK_USERS, isMock: true };
    }
    throw error;
  }
}

export async function patchIssue({ isDemoMode = false, id, payload } = {}) {
  if (isDemoMode) {
    const updated = updateMockIssue(id, payload);
    return { data: updated, isMock: true };
  }

  try {
    await api.patch(`/bugs/${id}/`, payload);
    const fullRes = await api.get(`/bugs/${id}/`);
    return { data: fullRes.data, isMock: false };
  } catch (error) {
    if (isBackendUnavailableError(error)) {
      const updated = updateMockIssue(id, payload);
      return { data: updated, isMock: true };
    }
    throw error;
  }
}

export async function getAllIssues({ isDemoMode = false, params = {}, maxPages = 6 } = {}) {
  if (isDemoMode) {
    const all = getMockIssues();
    const projectFilter = params.project ? Number(params.project) : null;
    const filtered = projectFilter ? all.filter((i) => Number(i.project) === projectFilter) : all;
    return { data: filtered, isMock: true };
  }

  const cleanParams = Object.fromEntries(
    Object.entries({ ...params, page: 1, page_size: 100 }).filter(
      ([, v]) => v !== '' && v !== null && v !== undefined
    )
  );

  try {
    const firstRes = await api.get('/bugs/', { params: cleanParams });
    const firstData = firstRes.data;
    if (Array.isArray(firstData)) {
      return { data: firstData, isMock: false };
    }
    let collected = [...(firstData?.results || [])];
    let nextUrl = firstData?.next;
    let page = 1;
    while (nextUrl && page < maxPages) {
      page += 1;
      const nextRes = await api.get(`/bugs/`, {
        params: { ...cleanParams, page },
      });
      const nextResults = nextRes.data?.results || [];
      collected = [...collected, ...nextResults];
      nextUrl = nextRes.data?.next;
    }
    return { data: collected, isMock: false };
  } catch (error) {
    if (isBackendUnavailableError(error)) {
      const all = getMockIssues();
      const projectFilter = params.project ? Number(params.project) : null;
      const filtered = projectFilter ? all.filter((i) => Number(i.project) === projectFilter) : all;
      return { data: filtered, isMock: true };
    }
    throw error;
  }
}
