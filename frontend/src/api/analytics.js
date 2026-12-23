import api, { isBackendUnavailableError } from './axios';
import {
  deriveSynchronizedKpis,
  getMockExecutiveAnalytics,
} from '../mocks/analyticsMockData';

function normalizeAnalyticsPayload(raw = {}) {
  const severityDistribution =
    raw.severityDistribution || raw.by_severity || raw.severity_distribution || {};
  const trend30d = Array.isArray(raw.trend30d || raw.trend_30d || raw.defect_trend)
    ? raw.trend30d || raw.trend_30d || raw.defect_trend
    : [];
  const categories = Array.isArray(
    raw.categories || raw.by_category || raw.category_breakdown
  )
    ? raw.categories || raw.by_category || raw.category_breakdown
    : [];
  const kpisRaw = raw.kpis || raw.summary || {};

  const derived = deriveSynchronizedKpis({
    severityDistribution,
    categories,
    trend30d,
    avgResolutionHours: Number(
      kpisRaw.avgResolutionHours ?? kpisRaw.avg_resolution_hours ?? 14.8
    ),
  });

  return {
    kpis: {
      totalDefects: Number(
        kpisRaw.totalDefects ?? kpisRaw.total_defects ?? kpisRaw.total ?? derived.totalDefects
      ),
      openDefects: Number(
        kpisRaw.openDefects ?? kpisRaw.open_defects ?? kpisRaw.open ?? derived.openDefects
      ),
      resolvedDefects: Number(
        kpisRaw.resolvedDefects ??
          kpisRaw.resolved_defects ??
          kpisRaw.resolved ??
          derived.resolvedDefects
      ),
      criticalCount: Number(
        kpisRaw.criticalCount ??
          kpisRaw.critical_count ??
          kpisRaw.criticalOpen ??
          kpisRaw.critical_open ??
          kpisRaw.critical ??
          derived.criticalCount
      ),
      resolutionRate30d: Number(
        kpisRaw.resolutionRate30d ??
          kpisRaw.resolution_rate_30d ??
          derived.resolutionRate30d
      ),
      avgResolutionHours: derived.avgResolutionHours,
    },
    severityDistribution,
    trend30d,
    categories,
    generatedAt: raw.generatedAt || raw.generated_at || new Date().toISOString(),
  };
}

/**
 * Fetches Executive Quality Analytics data from `/bugs/analytics/` with clean
 * fallback to standalone Milestone 3 mock data when in demo mode or when the
 * backend endpoint is not yet reachable/implemented.
 *
 * @param {Object} [options]
 * @param {boolean} [options.isDemoMode=false]
 * @param {string|number} [options.projectId='']
 * @returns {Promise<{ data: Object, isMock: boolean }>}
 */
export async function getExecutiveAnalytics({ isDemoMode = false, projectId = '' } = {}) {
  if (isDemoMode) {
    return {
      data: getMockExecutiveAnalytics({ projectId }),
      isMock: true,
    };
  }

  try {
    const params =
      projectId && projectId !== 'ALL' ? { project: projectId } : {};
    const response = await api.get('/bugs/analytics/', { params });
    return {
      data: normalizeAnalyticsPayload(response.data),
      isMock: false,
    };
  } catch (error) {
    const status = error?.response?.status;
    if (isBackendUnavailableError(error) || status === 404 || status === 501) {
      return {
        data: getMockExecutiveAnalytics({ projectId }),
        isMock: true,
      };
    }
    throw error;
  }
}
