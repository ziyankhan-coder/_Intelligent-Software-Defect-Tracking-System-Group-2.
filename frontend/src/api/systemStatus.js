import api, { isBackendUnavailableError } from './axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

const API_ROOT_URL = API_BASE_URL.replace(/\/api\/v1\/?$/, '');

const DEFAULT_DOCS_URL =
  import.meta.env.VITE_API_DOCS_URL || `${API_ROOT_URL}/api/docs/`;

const DEFAULT_REDOC_URL =
  import.meta.env.VITE_API_REDOC_URL || `${API_ROOT_URL}/api/redoc/`;

function getMockSystemStatus() {
  return {
    apiStatus: 'MOCK_FALLBACK',
    apiBaseUrl: API_BASE_URL,
    apiDocsUrl: DEFAULT_DOCS_URL,
    redocUrl: DEFAULT_REDOC_URL,
    githubWebhook: {
      status: 'CONNECTED',
      repository: 'bugflow-org/bugflow-platform',
      endpoint: '/api/v1/integrations/github/webhook/',
      lastEventType: 'pull_request.synchronize',
      lastDeliveryAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
      deliverySuccessRate: 99.4,
      recentDeliveries24h: 42,
    },
    checkedAt: new Date().toISOString(),
  };
}

function normalizeSystemStatus(raw = {}) {
  const webhook = raw.githubWebhook || raw.github_webhook || {};
  return {
    apiStatus: raw.apiStatus || raw.api_status || 'ONLINE',
    apiBaseUrl: raw.apiBaseUrl || raw.api_base_url || API_BASE_URL,
    apiDocsUrl: raw.apiDocsUrl || raw.api_docs_url || DEFAULT_DOCS_URL,
    redocUrl: raw.redocUrl || raw.redoc_url || DEFAULT_REDOC_URL,
    githubWebhook: {
      status: String(webhook.status || 'CONNECTED').toUpperCase(),
      repository: webhook.repository || 'bugflow-org/bugflow-platform',
      endpoint: webhook.endpoint || '/api/v1/integrations/github/webhook/',
      lastEventType: webhook.lastEventType || webhook.last_event_type || 'push',
      lastDeliveryAt:
        webhook.lastDeliveryAt || webhook.last_delivery_at || new Date().toISOString(),
      deliverySuccessRate: Number(
        webhook.deliverySuccessRate ?? webhook.delivery_success_rate ?? 100
      ),
      recentDeliveries24h: Number(
        webhook.recentDeliveries24h ?? webhook.recent_deliveries_24h ?? 0
      ),
    },
    checkedAt: raw.checkedAt || raw.checked_at || new Date().toISOString(),
  };
}

export async function getAdminSystemStatus({ isDemoMode = false } = {}) {
  if (isDemoMode) {
    return { data: getMockSystemStatus(), isMock: true };
  }

  try {
    const response = await api.get('/system/status/');
    return {
      data: normalizeSystemStatus(response.data),
      isMock: false,
    };
  } catch (error) {
    const status = error?.response?.status;
    if (isBackendUnavailableError(error) || status === 404 || status === 501) {
      return { data: getMockSystemStatus(), isMock: true };
    }
    throw error;
  }
}
