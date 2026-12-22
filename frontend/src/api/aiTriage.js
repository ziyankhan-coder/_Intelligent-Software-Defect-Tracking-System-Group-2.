import api, { isBackendUnavailableError } from './axios';

const LOCAL_CATEGORY_RULES = {
  UI: ['button', 'layout', 'alignment', 'font', 'color', 'display', 'screen', 'css', 'responsive', 'interface', 'visual', 'dropdown', 'kanban', 'mobile', 'menu', 'badge', 'chart', 'dashboard'],
  API: ['api', 'endpoint', 'server error', 'http', 'response', 'request failed', '500', '404', 'timeout', 'json', 'webhook', 'export', 'csv', 'pdf'],
  DB: ['database', 'sql', 'query', 'data loss', 'corruption', 'missing', 'connection', 'table', 'postgresql', 'mysql', 'migration'],
  Auth: ['login', 'logout', 'authentication', 'authorization', 'password', 'jwt', 'token', 'access denied', 'permission', 'unauthorized', 'sso', 'lockout'],
};

const LOCAL_SEVERITY_RULES = {
  Critical: ['data loss', 'database corruption', 'system crash', 'complete outage', 'system down', 'data breach', 'critical', 'charged twice', '500', '.exe'],
  High: ['login failure', 'authentication', 'api failure', 'payment', 'server error', 'unauthorized', 'service unavailable', 'crash', 'deactivated', 'safari'],
  Medium: ['validation', 'incorrect', 'functionality', 'not loading', 'timeout', 'broken', 'stale', 'missing'],
  Low: ['spelling', 'alignment', 'minor', 'font', 'color', 'cosmetic', 'overlap'],
};

function runLocalTriage(title = '', description = '') {
  const text = `${title} ${description}`.toLowerCase();

  let bestCategory = 'Unknown';
  let bestScore = 0;
  Object.entries(LOCAL_CATEGORY_RULES).forEach(([cat, keywords]) => {
    const score = keywords.reduce((sum, kw) => (text.includes(kw) ? sum + 1 : sum), 0);
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat;
    }
  });

  let predictedSeverity = 'Medium';
  for (const sev of ['Critical', 'High', 'Medium', 'Low']) {
    if (LOCAL_SEVERITY_RULES[sev].some((kw) => text.includes(kw))) {
      predictedSeverity = sev;
      break;
    }
  }

  return { category: bestCategory, severity: predictedSeverity };
}

function normalizeSeverityValue(rawSeverity) {
  const upper = String(rawSeverity || 'MEDIUM').toUpperCase();
  if (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(upper)) {
    return upper;
  }
  return 'MEDIUM';
}

function normalizeModuleValue(rawCategory) {
  if (['UI', 'API', 'DB', 'Auth'].includes(rawCategory)) {
    return rawCategory;
  }
  return '';
}

/**
 * Match the AI-predicted category/module to the best developer in the project.
 */
export function recommendDeveloperForTriage({ category = '', title = '', description = '', assignees = [] } = {}) {
  if (!Array.isArray(assignees) || assignees.length === 0) {
    return null;
  }

  const developers = assignees.filter((u) => u.role === 'DEVELOPER');
  const pool = developers.length > 0 ? developers : assignees;
  const text = `${category} ${title} ${description}`.toLowerCase();

  const wantsFrontend =
    category === 'UI' ||
    /\b(ui|css|layout|button|mobile|frontend|dashboard|kanban|badge|chart|modal|react)\b/.test(text);
  const wantsBackend =
    ['API', 'DB', 'Auth'].includes(category) ||
    /\b(api|auth|jwt|login|password|sql|db|database|500|endpoint|csv|export|payment|token)\b/.test(text);

  const scored = pool.map((dev) => {
    const dept = `${dev.department || ''} ${dev.first_name || ''} ${dev.last_name || ''} ${dev.username || ''}`.toLowerCase();
    let score = dev.role === 'DEVELOPER' ? 60 : 30;
    let reason = `Available ${dev.role_display || 'team member'} in project`;

    if (wantsFrontend && /front|ui|ux|web/.test(dept)) {
      score += 34;
      reason = `Frontend specialist matched to ${category !== 'Unknown' ? category : 'UI'} defect`;
    } else if (wantsBackend && /back|api|platform|data|auth|core/.test(dept)) {
      score += 34;
      reason = `Backend specialist matched to ${category !== 'Unknown' ? category : 'server/API'} defect`;
    } else if (dev.role === 'DEVELOPER') {
      score += 18;
      reason = `Developer matched for ${category !== 'Unknown' ? `${category} module` : 'general'} triage`;
    }

    return {
      developer: dev,
      confidence: Math.min(96, score),
      reason,
    };
  });

  scored.sort((a, b) => b.confidence - a.confidence);
  return scored[0] || null;
}

/**
 * Use the project-scoped developer recommendation returned by the live triage API.
 */
export async function analyzeBugDraft({
  isDemoMode = false,
  title = '',
  description = '',
  projectId = null,
  module = '',
  assignees = [],
} = {}) {
  const safeTitle = title.trim();
  const safeDesc = description.trim() || safeTitle;

  let prediction;
  let source = isDemoMode ? 'mock-fallback' : 'live-api';
  if (isDemoMode) {
    prediction = runLocalTriage(safeTitle, safeDesc);
  } else {
    try {
      const response = await api.post('/ai/analyze-draft/', {
        title: safeTitle,
        description: safeDesc,
        ...(projectId ? { project: Number(projectId) } : {}),
        ...(module ? { module } : {}),
      });
      prediction = response.data.data;
    } catch (error) {
      if (!isBackendUnavailableError(error)) throw error;
      prediction = runLocalTriage(safeTitle, safeDesc);
      source = 'mock-fallback';
    }
  }

  const suggestedDeveloper = prediction.recommended_developer;
  let recommendation = null;
  if (isDemoMode) {
    recommendation = recommendDeveloperForTriage({
      category: prediction.category, title: safeTitle, description: safeDesc, assignees,
    });
  } else if (suggestedDeveloper) {
    recommendation = {
      developer: assignees.find((user) => Number(user.id) === suggestedDeveloper.developer_id) || {
        id: suggestedDeveloper.developer_id,
        username: suggestedDeveloper.username,
      },
      score: suggestedDeveloper.score,
      reason: suggestedDeveloper.reason,
    };
  }

  return {
    category: prediction.category || 'Unknown',
    suggestedModule: normalizeModuleValue(prediction.category),
    severityLabel: prediction.severity || 'Medium',
    suggestedSeverity: normalizeSeverityValue(prediction.severity),
    recommendation,
    source,
  };
}
