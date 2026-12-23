/**
 * Canonical Milestone 3 Analytics & GitHub Mock Dataset.
 * All KPI cards, Severity Donut slices, Category bars, and 30-Day Trend totals
 * are derived from the same per-project defect snapshot so every count matches.
 */

const PROJECT_SNAPSHOTS = {
  1: {
    name: 'BugFlow Platform',
    avgResolutionHours: 14.2,
    categories: [
      { category: 'Authentication', open: 5, resolved: 8 },
      { category: 'API', open: 3, resolved: 6 },
      { category: 'Dashboard', open: 3, resolved: 7 },
      { category: 'Reports', open: 3, resolved: 4 },
      { category: 'Database', open: 2, resolved: 4 },
      { category: 'Attachments', open: 1, resolved: 2 },
      { category: 'Comments', open: 1, resolved: 1 },
    ],
    // Sum = 9 + 13 + 16 + 8 + 4 = 50 (matches categories open 18 + resolved 32 = 50)
    severityDistribution: {
      critical: 9,
      high: 13,
      medium: 16,
      low: 8,
      trivial: 4,
    },
    // Sum(reported) = 52, Sum(resolved) = 48 -> net +4. Start 14 -> ends at 18 (matches open = 18)
    startBacklog: 14,
    dailyPattern: [
      [2, 1], [2, 2], [1, 1], [3, 2], [2, 2],
      [1, 1], [0, 1], [2, 2], [3, 2], [3, 3],
      [2, 2], [2, 1], [1, 2], [1, 1], [3, 2],
      [2, 3], [1, 2], [3, 2], [2, 3], [1, 1],
      [1, 1], [3, 2], [2, 2], [1, 2], [2, 1],
      [1, 2], [1, 1], [2, 2], [1, 1], [2, 1],
    ],
  },
  2: {
    name: 'Customer Support Portal',
    avgResolutionHours: 18.6,
    categories: [
      { category: 'API', open: 2, resolved: 2 },
      { category: 'Issues', open: 2, resolved: 1 },
      { category: 'Authentication', open: 1, resolved: 1 },
      { category: 'Database', open: 0, resolved: 2 },
      { category: 'Attachments', open: 1, resolved: 0 },
    ],
    // Sum = 3 + 3 + 4 + 1 + 1 = 12 (matches categories open 6 + resolved 6 = 12)
    severityDistribution: {
      critical: 3,
      high: 3,
      medium: 4,
      low: 1,
      trivial: 1,
    },
    // Sum(reported) = 16, Sum(resolved) = 14 -> net +2. Start 4 -> ends at 6 (matches open = 6)
    startBacklog: 4,
    dailyPattern: [
      [0, 0], [1, 0], [0, 1], [1, 0], [0, 1],
      [0, 0], [0, 0], [1, 0], [1, 1], [1, 1],
      [0, 1], [1, 1], [0, 0], [0, 0], [1, 1],
      [1, 1], [1, 1], [1, 1], [1, 1], [0, 0],
      [0, 1], [1, 1], [1, 1], [0, 0], [1, 0],
      [1, 1], [0, 0], [1, 1], [0, 0], [0, 0],
    ],
  },
};

function mergeCategories(listA, listB) {
  const map = new Map();
  [...listA, ...listB].forEach((item) => {
    const existing = map.get(item.category) || {
      category: item.category,
      open: 0,
      resolved: 0,
    };
    existing.open += item.open;
    existing.resolved += item.resolved;
    map.set(item.category, existing);
  });
  return Array.from(map.values());
}

function buildTrendFromPattern(dailyPattern, targetEndingOpen) {
  const today = new Date();
  const netDelta = dailyPattern.reduce(
    (sum, [reported, resolved]) => sum + reported - resolved,
    0
  );
  let runningBacklog = Math.max(0, targetEndingOpen - netDelta);

  return dailyPattern.map(([reported, resolved], idx) => {
    const dayDate = new Date(today);
    dayDate.setDate(today.getDate() - (29 - idx));

    runningBacklog = Math.max(0, runningBacklog + reported - resolved);

    const isoDate = dayDate.toISOString().slice(0, 10);
    const label = dayDate.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });

    return {
      date: isoDate,
      label,
      reported,
      resolved,
      netOpen: runningBacklog,
    };
  });
}

/**
 * Computes consistent KPI summary directly from severityDistribution, categories,
 * and 30-day trend series so all dashboard visuals match identically.
 */
export function deriveSynchronizedKpis({
  severityDistribution = {},
  categories = [],
  trend30d = [],
  avgResolutionHours = 14.8,
}) {
  const severityTotal =
    Number(severityDistribution.critical ?? severityDistribution.CRITICAL ?? 0) +
    Number(severityDistribution.high ?? severityDistribution.HIGH ?? 0) +
    Number(severityDistribution.medium ?? severityDistribution.MEDIUM ?? 0) +
    Number(severityDistribution.low ?? severityDistribution.LOW ?? 0) +
    Number(severityDistribution.trivial ?? severityDistribution.TRIVIAL ?? 0);

  const criticalCount = Number(
    severityDistribution.critical ?? severityDistribution.CRITICAL ?? 0
  );

  const openFromCategories = categories.reduce(
    (sum, item) => sum + Number(item.open ?? 0),
    0
  );
  const resolvedFromCategories = categories.reduce(
    (sum, item) => sum + Number(item.resolved ?? 0),
    0
  );
  const categoryTotal = openFromCategories + resolvedFromCategories;

  const totalDefects = severityTotal || categoryTotal;
  const latestTrendBacklog =
    trend30d.length > 0 ? Number(trend30d[trend30d.length - 1]?.netOpen ?? 0) : 0;
  const openDefects = categories.length > 0 ? openFromCategories : latestTrendBacklog;
  const resolvedDefects =
    categories.length > 0
      ? resolvedFromCategories
      : Math.max(0, totalDefects - openDefects);

  const reported30d = trend30d.reduce((s, d) => s + Number(d.reported ?? 0), 0);
  const resolved30d = trend30d.reduce((s, d) => s + Number(d.resolved ?? 0), 0);
  const resolutionRate30d =
    reported30d > 0 ? Math.min(100, Math.round((resolved30d / reported30d) * 100)) : 0;

  return {
    totalDefects,
    openDefects,
    resolvedDefects,
    criticalCount,
    resolutionRate30d,
    avgResolutionHours,
  };
}

/**
 * Returns complete Milestone 3 Executive Quality Analytics mock dataset
 * where KPI cards, Severity Donut, 30-Day Trend, and Category Bar counts align.
 */
export function getMockExecutiveAnalytics({ projectId = '' } = {}) {
  const numericProject = projectId && projectId !== 'ALL' ? Number(projectId) : null;

  let categories;
  let severityDistribution;
  let dailyPattern;
  let avgResolutionHours;

  if (numericProject && PROJECT_SNAPSHOTS[numericProject]) {
    const snap = PROJECT_SNAPSHOTS[numericProject];
    categories = snap.categories.map((c) => ({ ...c }));
    severityDistribution = { ...snap.severityDistribution };
    dailyPattern = snap.dailyPattern;
    avgResolutionHours = snap.avgResolutionHours;
  } else {
    const s1 = PROJECT_SNAPSHOTS[1];
    const s2 = PROJECT_SNAPSHOTS[2];
    categories = mergeCategories(s1.categories, s2.categories);
    severityDistribution = {
      critical: s1.severityDistribution.critical + s2.severityDistribution.critical,
      high: s1.severityDistribution.high + s2.severityDistribution.high,
      medium: s1.severityDistribution.medium + s2.severityDistribution.medium,
      low: s1.severityDistribution.low + s2.severityDistribution.low,
      trivial: s1.severityDistribution.trivial + s2.severityDistribution.trivial,
    };
    dailyPattern = s1.dailyPattern.map(([r1, res1], idx) => [
      r1 + s2.dailyPattern[idx][0],
      res1 + s2.dailyPattern[idx][1],
    ]);
    avgResolutionHours = Number(
      ((s1.avgResolutionHours * 50 + s2.avgResolutionHours * 12) / 62).toFixed(1)
    );
  }

  const targetEndingOpen = categories.reduce((s, c) => s + c.open, 0);
  const trend30d = buildTrendFromPattern(dailyPattern, targetEndingOpen);
  const kpis = deriveSynchronizedKpis({
    severityDistribution,
    categories,
    trend30d,
    avgResolutionHours,
  });

  return {
    kpis,
    severityDistribution,
    trend30d,
    categories,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Linked GitHub Commits and Pull Requests per Bug ID (Milestone 3 mock data).
 */
const minutesAgo = (mins) => new Date(Date.now() - mins * 60 * 1000).toISOString();
const hoursAgo = (hrs) => new Date(Date.now() - hrs * 60 * 60 * 1000).toISOString();
const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

export const MOCK_GITHUB_LINKS_BY_ISSUE = {
  101: {
    repository: 'bugflow-org/bugflow-platform',
    pullRequests: [
      {
        id: 248,
        number: 248,
        title: 'fix(auth): safely URI-decode credentials containing percent signs',
        state: 'OPEN',
        reviewStatus: 'APPROVED',
        checksStatus: 'PASSING',
        author: 'dev1',
        sourceBranch: 'fix/bf-101-login-percent-sign',
        targetBranch: 'main',
        updatedAt: minutesAgo(38),
        url: 'https://github.com/bugflow-org/bugflow-platform/pull/248',
      },
    ],
    commits: [
      {
        sha: '9f4a21c8e7b104d2f3a81e7b0c1234567890abcd',
        shortSha: '9f4a21c',
        message: 'fix(auth): escape special percent tokens before password hash verify',
        author: 'Dev One',
        authorUsername: 'dev1',
        branch: 'fix/bf-101-login-percent-sign',
        committedAt: hoursAgo(2),
        url: 'https://github.com/bugflow-org/bugflow-platform/commit/9f4a21c8e7b104d2f3a81e7b0c1234567890abcd',
      },
      {
        sha: '3b8d10e4a12c9f00112233445566778899aabbcc',
        shortSha: '3b8d10e',
        message: 'test(auth): add regression test for % character in login payload',
        author: 'Dev One',
        authorUsername: 'dev1',
        branch: 'fix/bf-101-login-percent-sign',
        committedAt: minutesAgo(45),
        url: 'https://github.com/bugflow-org/bugflow-platform/commit/3b8d10e4a12c9f00112233445566778899aabbcc',
      },
    ],
  },
  102: {
    repository: 'bugflow-org/bugflow-platform',
    pullRequests: [
      {
        id: 251,
        number: 251,
        title: 'fix(reports): enforce project membership filter on CSV export',
        state: 'DRAFT',
        reviewStatus: 'REVIEW_PENDING',
        checksStatus: 'FAILING',
        author: 'dev1',
        sourceBranch: 'fix/bf-102-csv-export-acl',
        targetBranch: 'main',
        updatedAt: minutesAgo(22),
        url: 'https://github.com/bugflow-org/bugflow-platform/pull/251',
      },
    ],
    commits: [
      {
        sha: '7c2e55a19d0f4e32109876543210fedcba987654',
        shortSha: '7c2e55a',
        message: 'fix(reports): scope export queryset to request.user memberships',
        author: 'Dev One',
        authorUsername: 'dev1',
        branch: 'fix/bf-102-csv-export-acl',
        committedAt: minutesAgo(35),
        url: 'https://github.com/bugflow-org/bugflow-platform/commit/7c2e55a19d0f4e32109876543210fedcba987654',
      },
    ],
  },
  103: {
    repository: 'bugflow-org/bugflow-platform',
    pullRequests: [
      {
        id: 244,
        number: 244,
        title: 'fix(dashboard): invalidate summary cache after issue status patch',
        state: 'OPEN',
        reviewStatus: 'APPROVED',
        checksStatus: 'PASSING',
        author: 'dev2',
        sourceBranch: 'fix/bf-103-stale-dashboard-counts',
        targetBranch: 'main',
        updatedAt: hoursAgo(5),
        url: 'https://github.com/bugflow-org/bugflow-platform/pull/244',
      },
    ],
    commits: [
      {
        sha: '4d19f8c22a7e5b6c1122aabbccddeeff00112233',
        shortSha: '4d19f8c',
        message: 'fix(dashboard): trigger summary re-fetch on status transition',
        author: 'Ramya Frontend',
        authorUsername: 'dev2',
        branch: 'fix/bf-103-stale-dashboard-counts',
        committedAt: hoursAgo(6),
        url: 'https://github.com/bugflow-org/bugflow-platform/commit/4d19f8c22a7e5b6c1122aabbccddeeff00112233',
      },
    ],
  },
  104: {
    repository: 'bugflow-org/bugflow-platform',
    pullRequests: [
      {
        id: 242,
        number: 242,
        title: 'fix(api): return HTTP 400 validation error for unknown issue status',
        state: 'OPEN',
        reviewStatus: 'CHANGES_REQUESTED',
        checksStatus: 'PASSING',
        author: 'dev1',
        sourceBranch: 'fix/bf-104-status-validation',
        targetBranch: 'main',
        updatedAt: daysAgo(1),
        url: 'https://github.com/bugflow-org/bugflow-platform/pull/242',
      },
    ],
    commits: [
      {
        sha: '6a01d4f7890abc1234567890abcdef1234567890',
        shortSha: '6a01d4f',
        message: 'fix(api): validate workflow status choices in IssuePatchSerializer',
        author: 'Dev One',
        authorUsername: 'dev1',
        branch: 'fix/bf-104-status-validation',
        committedAt: daysAgo(1),
        url: 'https://github.com/bugflow-org/bugflow-platform/commit/6a01d4f7890abc1234567890abcdef1234567890',
      },
    ],
  },
  105: {
    repository: 'bugflow-org/bugflow-platform',
    pullRequests: [],
    commits: [
      {
        sha: '2e9b71c445566778899aabbccddeeff001122445',
        shortSha: '2e9b71c',
        message: 'chore(auth): add user.is_active guard in JWT refresh serializer',
        author: 'Dev One',
        authorUsername: 'dev1',
        branch: 'wip/bf-105-jwt-active-check',
        committedAt: daysAgo(2),
        url: 'https://github.com/bugflow-org/bugflow-platform/commit/2e9b71c445566778899aabbccddeeff001122445',
      },
    ],
  },
  106: {
    repository: 'bugflow-org/bugflow-platform',
    pullRequests: [
      {
        id: 235,
        number: 235,
        title: 'fix(nav): close mobile navigation drawer automatically on route change',
        state: 'MERGED',
        reviewStatus: 'APPROVED',
        checksStatus: 'PASSING',
        author: 'dev2',
        sourceBranch: 'fix/bf-106-mobile-drawer',
        targetBranch: 'main',
        updatedAt: daysAgo(4),
        url: 'https://github.com/bugflow-org/bugflow-platform/pull/235',
      },
    ],
    commits: [
      {
        sha: 'c81f34b90123456789abcdef0123456789abcdef',
        shortSha: 'c81f34b',
        message: 'fix(nav): close sidebar drawer when NavLink triggers navigation',
        author: 'Ramya Frontend',
        authorUsername: 'dev2',
        branch: 'fix/bf-106-mobile-drawer',
        committedAt: daysAgo(4),
        url: 'https://github.com/bugflow-org/bugflow-platform/commit/c81f34b90123456789abcdef0123456789abcdef',
      },
    ],
  },
  107: {
    repository: 'bugflow-org/customer-support-portal',
    pullRequests: [
      {
        id: 89,
        number: 89,
        title: 'fix(payments): enforce idempotency key on refund gateway retries',
        state: 'OPEN',
        reviewStatus: 'REVIEW_PENDING',
        checksStatus: 'PENDING',
        author: 'dev1',
        sourceBranch: 'fix/csp-107-refund-idempotency',
        targetBranch: 'main',
        updatedAt: minutesAgo(14),
        url: 'https://github.com/bugflow-org/customer-support-portal/pull/89',
      },
    ],
    commits: [
      {
        sha: '5f12a8e76543210fedcba9876543210abcdef123',
        shortSha: '5f12a8e',
        message: 'fix(payments): attach deterministic idempotency-key header on retry',
        author: 'Dev One',
        authorUsername: 'dev1',
        branch: 'fix/csp-107-refund-idempotency',
        committedAt: minutesAgo(18),
        url: 'https://github.com/bugflow-org/customer-support-portal/commit/5f12a8e76543210fedcba9876543210abcdef123',
      },
    ],
  },
  108: {
    repository: 'bugflow-org/bugflow-platform',
    pullRequests: [],
    commits: [],
  },
  109: {
    repository: 'bugflow-org/bugflow-platform',
    pullRequests: [
      {
        id: 229,
        number: 229,
        title: 'fix(uploads): enforce strict MIME & extension allow-list on attachments',
        state: 'MERGED',
        reviewStatus: 'APPROVED',
        checksStatus: 'PASSING',
        author: 'dev1',
        sourceBranch: 'fix/bf-109-attachment-allowlist',
        targetBranch: 'main',
        updatedAt: daysAgo(6),
        url: 'https://github.com/bugflow-org/bugflow-platform/pull/229',
      },
      {
        id: 226,
        number: 226,
        title: 'wip(uploads): block .exe extension only (superseded)',
        state: 'CLOSED',
        reviewStatus: 'CHANGES_REQUESTED',
        checksStatus: 'FAILING',
        author: 'dev1',
        sourceBranch: 'fix/bf-109-block-exe',
        targetBranch: 'main',
        updatedAt: daysAgo(7),
        url: 'https://github.com/bugflow-org/bugflow-platform/pull/226',
      },
    ],
    commits: [
      {
        sha: 'a44d90e112233445566778899001122334455667',
        shortSha: 'a44d90e',
        message: 'fix(uploads): validate content-type and extension allow-list',
        author: 'Dev One',
        authorUsername: 'dev1',
        branch: 'fix/bf-109-attachment-allowlist',
        committedAt: daysAgo(6),
        url: 'https://github.com/bugflow-org/bugflow-platform/commit/a44d90e112233445566778899001122334455667',
      },
    ],
  },
  110: {
    repository: 'bugflow-org/customer-support-portal',
    pullRequests: [
      {
        id: 92,
        number: 92,
        title: 'fix(badges): map REOPENED status to distinct rose badge token',
        state: 'OPEN',
        reviewStatus: 'APPROVED',
        checksStatus: 'PASSING',
        author: 'dev2',
        sourceBranch: 'fix/csp-110-reopened-badge',
        targetBranch: 'main',
        updatedAt: hoursAgo(3),
        url: 'https://github.com/bugflow-org/customer-support-portal/pull/92',
      },
    ],
    commits: [
      {
        sha: 'e71c03d99887766554433221100ffeeddccbbaa9',
        shortSha: 'e71c03d',
        message: 'fix(ui): add rose status badge styles for REOPENED issues',
        author: 'Ramya Frontend',
        authorUsername: 'dev2',
        branch: 'fix/csp-110-reopened-badge',
        committedAt: hoursAgo(4),
        url: 'https://github.com/bugflow-org/customer-support-portal/commit/e71c03d99887766554433221100ffeeddccbbaa9',
      },
    ],
  },
};

export function getMockGitHubLinks(issueId) {
  const numericId = Number(issueId);
  const found = MOCK_GITHUB_LINKS_BY_ISSUE[numericId];
  if (found) {
    return {
      repository: found.repository,
      pullRequests: [...found.pullRequests],
      commits: [...found.commits],
    };
  }
  return {
    repository: 'bugflow-org/bugflow-platform',
    pullRequests: [],
    commits: [],
  };
}
