import api, { isBackendUnavailableError } from './axios';

const minutesAgo = (mins) => new Date(Date.now() - mins * 60 * 1000).toISOString();
const hoursAgo = (hrs) => new Date(Date.now() - hrs * 60 * 60 * 1000).toISOString();
const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

const INITIAL_MOCK_NOTIFICATIONS = [
  {
    id: 'notif-1',
    type: 'GITHUB_WEBHOOK',
    title: 'GitHub Webhook: PR #251 Checks Failing',
    message: 'pull_request.synchronize received for BF-102 ("enforce project membership filter on CSV export").',
    targetUrl: '/bugs/102',
    createdAt: minutesAgo(14),
    isRead: false,
  },
  {
    id: 'notif-2',
    type: 'AI_TRIAGE',
    title: 'AI Triage Routed BF-101',
    message: '94% confidence match assigned Auth 500 percent-sign defect to Dev One.',
    targetUrl: '/bugs/101',
    createdAt: minutesAgo(42),
    isRead: false,
  },
  {
    id: 'notif-3',
    type: 'SPRINT',
    title: 'Sprint 14 Quality Gate Alert',
    message: '2 critical defects remain active in the current sprint backlog ahead of QA freeze.',
    targetUrl: '/board',
    createdAt: hoursAgo(4),
    isRead: false,
  },
  {
    id: 'notif-4',
    type: 'GITHUB_PR',
    title: 'PR #244 Approved for BF-103',
    message: 'Dashboard summary cache invalidation fix passed all CI checks and awaits QA.',
    targetUrl: '/bugs/103',
    createdAt: daysAgo(1),
    isRead: false,
  },
  {
    id: 'notif-5',
    type: 'GITHUB_PR',
    title: 'PR #235 Merged to main',
    message: 'BF-106 mobile navigation drawer fix was merged and deployed.',
    targetUrl: '/bugs/106',
    createdAt: daysAgo(3),
    isRead: true,
  },
];

let mockNotificationsStore = [...INITIAL_MOCK_NOTIFICATIONS];

function normalizeNotification(item) {
  return {
    id: item.id,
    type: String(item.type || item.category || 'BUG_ASSIGNED').toUpperCase(),
    title: item.title || 'BugFlow Notification',
    message: item.message || item.body || '',
    targetUrl: item.targetUrl || item.target_url || '/issues',
    createdAt: item.createdAt || item.created_at || new Date().toISOString(),
    isRead: Boolean(item.isRead ?? item.is_read ?? false),
  };
}

export async function getNotifications({ isDemoMode = false } = {}) {
  if (isDemoMode) {
    return {
      data: mockNotificationsStore.map((n) => ({ ...n })),
      isMock: true,
    };
  }

  try {
    const response = await api.get('/notifications/');
    const rawList = Array.isArray(response.data)
      ? response.data
      : response.data?.results || [];
    return {
      data: rawList.map(normalizeNotification),
      isMock: false,
    };
  } catch (error) {
    const status = error?.response?.status;
    if (isBackendUnavailableError(error) || status === 404 || status === 501) {
      return {
        data: mockNotificationsStore.map((n) => ({ ...n })),
        isMock: true,
      };
    }
    throw error;
  }
}

export async function markNotificationRead({ isDemoMode = false, notificationId } = {}) {
  mockNotificationsStore = mockNotificationsStore.map((n) =>
    n.id === notificationId ? { ...n, isRead: true } : n
  );

  if (isDemoMode) {
    return { success: true, isMock: true };
  }

  try {
    await api.post(`/notifications/${notificationId}/read/`);
    return { success: true, isMock: false };
  } catch (error) {
    const status = error?.response?.status;
    if (isBackendUnavailableError(error) || status === 404 || status === 501) {
      return { success: true, isMock: true };
    }
    throw error;
  }
}

export async function markAllNotificationsRead({ isDemoMode = false } = {}) {
  mockNotificationsStore = mockNotificationsStore.map((n) => ({
    ...n,
    isRead: true,
  }));

  if (isDemoMode) {
    return { success: true, isMock: true };
  }

  try {
    await api.post('/notifications/mark-all-read/');
    return { success: true, isMock: false };
  } catch (error) {
    const status = error?.response?.status;
    if (isBackendUnavailableError(error) || status === 404 || status === 501) {
      return { success: true, isMock: true };
    }
    throw error;
  }
}
