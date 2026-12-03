export const WORKFLOW_TRANSITIONS = {
  OPEN: [
    { status: 'TRIAGED', label: 'Triage Issue', tone: 'sky' },
    { status: 'IN_PROGRESS', label: 'Start Progress', tone: 'amber' },
  ],
  TRIAGED: [
    { status: 'IN_PROGRESS', label: 'Start Progress', tone: 'amber' },
    { status: 'CODE_REVIEW', label: 'Send to Review', tone: 'purple' },
    { status: 'OPEN', label: 'Move to Open', tone: 'slate' },
  ],
  IN_PROGRESS: [
    { status: 'CODE_REVIEW', label: 'Send to Code Review', tone: 'purple' },
    { status: 'QA_TESTING', label: 'Ready for QA', tone: 'cyan' },
    { status: 'TRIAGED', label: 'Return to Triaged', tone: 'slate' },
  ],
  CODE_REVIEW: [
    { status: 'QA_TESTING', label: 'Approve for QA', tone: 'cyan' },
    { status: 'IN_PROGRESS', label: 'Request Changes', tone: 'amber' },
  ],
  QA_TESTING: [
    { status: 'CLOSED', label: 'Verify & Close', tone: 'emerald', requiresNonDeveloper: true },
    { status: 'REOPENED', label: 'Fail & Reopen', tone: 'rose' },
    { status: 'IN_PROGRESS', label: 'Return to Dev', tone: 'amber' },
  ],
  CLOSED: [
    { status: 'REOPENED', label: 'Reopen Issue', tone: 'rose' },
  ],
  REOPENED: [
    { status: 'IN_PROGRESS', label: 'Start Progress', tone: 'amber' },
    { status: 'TRIAGED', label: 'Re-Triage', tone: 'sky' },
    { status: 'QA_TESTING', label: 'Send to QA', tone: 'cyan' },
    { status: 'CLOSED', label: 'Close Issue', tone: 'emerald', requiresNonDeveloper: true },
  ],
};

export const KANBAN_COLUMNS = [
  {
    status: 'OPEN',
    label: 'Open',
    headerAccent: 'border-t-blue-500',
    dotClass: 'bg-blue-500',
    badgeClass: 'bg-blue-50 text-blue-700',
  },
  {
    status: 'TRIAGED',
    label: 'Triaged',
    headerAccent: 'border-t-sky-500',
    dotClass: 'bg-sky-500',
    badgeClass: 'bg-sky-50 text-sky-700',
  },
  {
    status: 'IN_PROGRESS',
    label: 'In Progress',
    headerAccent: 'border-t-amber-500',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-700',
  },
  {
    status: 'CODE_REVIEW',
    label: 'Code Review',
    headerAccent: 'border-t-purple-500',
    dotClass: 'bg-purple-500',
    badgeClass: 'bg-purple-50 text-purple-700',
  },
  {
    status: 'QA_TESTING',
    label: 'QA Testing',
    headerAccent: 'border-t-cyan-500',
    dotClass: 'bg-cyan-500',
    badgeClass: 'bg-cyan-50 text-cyan-700',
  },
  {
    status: 'CLOSED',
    label: 'Closed',
    headerAccent: 'border-t-emerald-500',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-700',
  },
  {
    status: 'REOPENED',
    label: 'Reopened',
    headerAccent: 'border-t-rose-500',
    dotClass: 'bg-rose-500',
    badgeClass: 'bg-rose-50 text-rose-700',
  },
];

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'when', 'while', 'after', 'before', 'into', 'this', 'that', 'it', 'its',
  'not', 'no', 'can', 'cannot', 'does', 'do', 'did', 'has', 'have', 'had',
  'issue', 'bug', 'error', 'page', 'user', 'users', 'system', 'app',
]);

function tokenize(text) {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word));
}

/**
 * Compute lightweight duplicate bug similarity scores against existing issues.
 */
export function findPotentialDuplicates({
  title = '',
  description = '',
  issues = [],
  excludeId = null,
  projectId = null,
  limit = 3,
} = {}) {
  const queryTokens = new Set(tokenize(`${title} ${description}`));
  const titleTokens = new Set(tokenize(title));
  if (queryTokens.size < 2) return [];

  const normalizedTitle = title.trim().toLowerCase();

  const scored = issues
    .filter((item) => {
      if (excludeId && Number(item.id) === Number(excludeId)) return false;
      if (projectId && item.project && Number(item.project) !== Number(projectId)) return false;
      return true;
    })
    .map((item) => {
      const candidateTitle = (item.title || '').toLowerCase();
      const candidateTokens = new Set(tokenize(`${item.title || ''} ${item.description || ''}`));
      const candidateTitleTokens = new Set(tokenize(item.title || ''));

      let overlap = 0;
      queryTokens.forEach((tok) => {
        if (candidateTokens.has(tok)) overlap += 1;
      });

      let titleOverlap = 0;
      titleTokens.forEach((tok) => {
        if (candidateTitleTokens.has(tok)) titleOverlap += 1;
      });

      const unionSize = new Set([...queryTokens, ...candidateTokens]).size || 1;
      const jaccard = overlap / unionSize;
      const titleRatio = titleTokens.size > 0 ? titleOverlap / titleTokens.size : 0;
      const substringBoost =
        normalizedTitle.length >= 8 &&
        (candidateTitle.includes(normalizedTitle) || normalizedTitle.includes(candidateTitle))
          ? 0.35
          : 0;

      const score = Math.min(0.98, jaccard * 0.65 + titleRatio * 0.55 + substringBoost);
      return {
        issue: item,
        overlap,
        score,
        similarityPct: Math.round(score * 100),
      };
    })
    .filter((entry) => entry.overlap >= 2 && entry.score >= 0.28)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored;
}
