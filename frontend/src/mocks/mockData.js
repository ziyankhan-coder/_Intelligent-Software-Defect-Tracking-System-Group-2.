/**
 * TEMPORARY MOCK DATA (Offline / Backend-Unavailable Fallback Only)
 * Shapes strictly mirror the Django REST Framework serializers in:
 * - backend/apps/users/serializers.py
 * - backend/apps/issues/serializers.py
 * - backend/apps/issues/views.py (IssueSummaryView)
 * - backend/apps/collab/serializers.py
 */

export const DEMO_CREDENTIALS = {
  username: 'dev2',
  email: 'dev2@bugflow.test',
  password: 'DemoUser@2026',
};

export const MOCK_USERS = [
  {
    id: 1,
    username: 'admin1',
    email: 'admin1@bugflow.test',
    first_name: 'Asha',
    last_name: 'Admin',
    role: 'ADMIN',
    role_display: 'Admin',
    department: 'Platform',
  },
  {
    id: 2,
    username: 'manager1',
    email: 'manager1@bugflow.test',
    first_name: 'Meera',
    last_name: 'Manager',
    role: 'MANAGER',
    role_display: 'Project Manager',
    department: 'Engineering',
  },
  {
    id: 3,
    username: 'dev1',
    email: 'dev1@bugflow.test',
    first_name: 'Dev',
    last_name: 'One',
    role: 'DEVELOPER',
    role_display: 'Developer',
    department: 'Backend',
  },
  {
    id: 4,
    username: 'dev2',
    email: 'dev2@bugflow.test',
    first_name: 'Ramya',
    last_name: 'Frontend',
    role: 'DEVELOPER',
    role_display: 'Developer',
    department: 'Frontend UI',
  },
  {
    id: 5,
    username: 'qa1',
    email: 'qa1@bugflow.test',
    first_name: 'Quinn',
    last_name: 'Tester',
    role: 'QA',
    role_display: 'QA Tester',
    department: 'Quality',
  },
];

export const MOCK_PROJECTS = [
  {
    id: 1,
    name: 'BugFlow Platform',
    key: 'BF',
    description: 'Core intelligent defect tracking and issue resolution platform.',
    members_count: 4,
    issues_count: 8,
  },
  {
    id: 2,
    name: 'Customer Support Portal',
    key: 'CSP',
    description: 'Customer-facing support and ticketing portal.',
    members_count: 4,
    issues_count: 2,
  },
];

const INITIAL_MOCK_ISSUES = [
  {
    id: 101,
    title: 'Login returns 500 when password contains a percent sign',
    description: 'Server error on login for passwords containing % characters during token generation.',
    reproduction_steps: '1. Go to /login\n2. Enter username and a password with %\n3. Submit form',
    issue_type: 'BUG',
    type_display: 'Bug',
    severity: 'CRITICAL',
    severity_display: 'Critical',
    priority: 'URGENT',
    priority_display: 'Urgent',
    status: 'OPEN',
    status_display: 'Open',
    module: 'Authentication',
    tags: 'auth,login,500',
    project: 1,
    project_name: 'BugFlow Platform',
    project_key: 'BF',
    reporter: 5,
    reporter_detail: MOCK_USERS[4],
    assignee: 3,
    assignee_detail: MOCK_USERS[2],
    is_duplicate: false,
    created_at: '2026-11-28T09:15:00Z',
    updated_at: '2026-11-28T09:15:00Z',
  },
  {
    id: 102,
    title: 'CSV export includes issues from projects the user cannot access',
    description: 'Export endpoint ignores project membership filtering for developer accounts.',
    reproduction_steps: '1. Log in as dev1\n2. Trigger CSV export\n3. Observe foreign project IDs',
    issue_type: 'BUG',
    type_display: 'Bug',
    severity: 'CRITICAL',
    severity_display: 'Critical',
    priority: 'URGENT',
    priority_display: 'Urgent',
    status: 'IN_PROGRESS',
    status_display: 'In Progress',
    module: 'Reports',
    tags: 'security,export',
    project: 1,
    project_name: 'BugFlow Platform',
    project_key: 'BF',
    reporter: 2,
    reporter_detail: MOCK_USERS[1],
    assignee: 3,
    assignee_detail: MOCK_USERS[2],
    is_duplicate: false,
    created_at: '2026-11-27T14:20:00Z',
    updated_at: '2026-11-29T10:00:00Z',
  },
  {
    id: 103,
    title: 'Dashboard summary cards show stale counts after closing an issue',
    description: 'Counts update only after a hard browser refresh when status changes to CLOSED.',
    reproduction_steps: '1. Open Dashboard\n2. Close an issue\n3. Return to Dashboard',
    issue_type: 'BUG',
    type_display: 'Bug',
    severity: 'MEDIUM',
    severity_display: 'Medium',
    priority: 'MEDIUM',
    priority_display: 'Medium',
    status: 'QA_TESTING',
    status_display: 'QA Testing',
    module: 'Dashboard',
    tags: 'dashboard,cache',
    project: 1,
    project_name: 'BugFlow Platform',
    project_key: 'BF',
    reporter: 5,
    reporter_detail: MOCK_USERS[4],
    assignee: 4,
    assignee_detail: MOCK_USERS[3],
    is_duplicate: false,
    created_at: '2026-11-26T11:40:00Z',
    updated_at: '2026-11-29T16:30:00Z',
  },
  {
    id: 104,
    title: 'PATCH issue with invalid status returns 500 instead of 400',
    description: 'Unhandled ValueError when an unknown workflow status string is submitted.',
    reproduction_steps: '1. Send PATCH /api/v1/bugs/104/ with status=UNKNOWN',
    issue_type: 'BUG',
    type_display: 'Bug',
    severity: 'HIGH',
    severity_display: 'High',
    priority: 'HIGH',
    priority_display: 'High',
    status: 'CODE_REVIEW',
    status_display: 'Code Review',
    module: 'API',
    tags: 'api,validation',
    project: 1,
    project_name: 'BugFlow Platform',
    project_key: 'BF',
    reporter: 3,
    reporter_detail: MOCK_USERS[2],
    assignee: 3,
    assignee_detail: MOCK_USERS[2],
    is_duplicate: false,
    created_at: '2026-11-25T16:10:00Z',
    updated_at: '2026-11-28T11:20:00Z',
  },
  {
    id: 105,
    title: 'JWT refresh token accepted after user is deactivated',
    description: 'Deactivated users can keep refreshing tokens until the refresh token expires.',
    reproduction_steps: '1. Deactivate user\n2. Call /auth/token/refresh/ with previous refresh token',
    issue_type: 'BUG',
    type_display: 'Bug',
    severity: 'HIGH',
    severity_display: 'High',
    priority: 'URGENT',
    priority_display: 'Urgent',
    status: 'TRIAGED',
    status_display: 'Triaged',
    module: 'Authentication',
    tags: 'jwt,security',
    project: 1,
    project_name: 'BugFlow Platform',
    project_key: 'BF',
    reporter: 2,
    reporter_detail: MOCK_USERS[1],
    assignee: 3,
    assignee_detail: MOCK_USERS[2],
    is_duplicate: false,
    created_at: '2026-11-24T08:45:00Z',
    updated_at: '2026-11-26T09:10:00Z',
  },
  {
    id: 106,
    title: 'Mobile menu stays open after navigating to Issues page',
    description: 'Slide-over navigation drawer does not collapse automatically on route change.',
    reproduction_steps: '1. Open app on 375px viewport\n2. Open menu\n3. Tap Issues link',
    issue_type: 'BUG',
    type_display: 'Bug',
    severity: 'LOW',
    severity_display: 'Low',
    priority: 'LOW',
    priority_display: 'Low',
    status: 'CLOSED',
    status_display: 'Closed',
    module: 'Dashboard',
    tags: 'mobile,navigation',
    project: 1,
    project_name: 'BugFlow Platform',
    project_key: 'BF',
    reporter: 5,
    reporter_detail: MOCK_USERS[4],
    assignee: 4,
    assignee_detail: MOCK_USERS[3],
    is_duplicate: false,
    created_at: '2026-11-22T12:00:00Z',
    updated_at: '2026-11-25T15:00:00Z',
  },
  {
    id: 107,
    title: 'Refund request charged twice on gateway retry',
    description: 'Retrying after a network timeout creates a duplicate refund transaction.',
    reproduction_steps: '1. Simulate 504 on refund API\n2. Click retry',
    issue_type: 'BUG',
    type_display: 'Bug',
    severity: 'CRITICAL',
    severity_display: 'Critical',
    priority: 'URGENT',
    priority_display: 'Urgent',
    status: 'IN_PROGRESS',
    status_display: 'In Progress',
    module: 'API',
    tags: 'payments,idempotency',
    project: 2,
    project_name: 'Customer Support Portal',
    project_key: 'CSP',
    reporter: 2,
    reporter_detail: MOCK_USERS[1],
    assignee: 3,
    assignee_detail: MOCK_USERS[2],
    is_duplicate: false,
    created_at: '2026-11-21T17:30:00Z',
    updated_at: '2026-11-28T13:15:00Z',
  },
  {
    id: 108,
    title: 'Comment editor loses unsaved text on browser back navigation',
    description: 'Draft comment state is cleared immediately when navigating back.',
    reproduction_steps: '1. Type comment\n2. Press browser back\n3. Return to issue',
    issue_type: 'BUG',
    type_display: 'Bug',
    severity: 'TRIVIAL',
    severity_display: 'Trivial',
    priority: 'LOW',
    priority_display: 'Low',
    status: 'OPEN',
    status_display: 'Open',
    module: 'Comments',
    tags: 'ux,comments',
    project: 1,
    project_name: 'BugFlow Platform',
    project_key: 'BF',
    reporter: 4,
    reporter_detail: MOCK_USERS[3],
    assignee: null,
    assignee_detail: null,
    is_duplicate: false,
    created_at: '2026-11-20T10:15:00Z',
    updated_at: '2026-11-20T10:15:00Z',
  },
  {
    id: 109,
    title: 'Attachment upload accepts executable .exe files',
    description: 'Missing file extension allow-list validation on issue attachment uploads.',
    reproduction_steps: '1. Open issue\n2. Upload sample.exe\n3. File is accepted',
    issue_type: 'BUG',
    type_display: 'Bug',
    severity: 'HIGH',
    severity_display: 'High',
    priority: 'HIGH',
    priority_display: 'High',
    status: 'CLOSED',
    status_display: 'Closed',
    module: 'Attachments',
    tags: 'security,upload',
    project: 1,
    project_name: 'BugFlow Platform',
    project_key: 'BF',
    reporter: 5,
    reporter_detail: MOCK_USERS[4],
    assignee: 3,
    assignee_detail: MOCK_USERS[2],
    is_duplicate: false,
    created_at: '2026-11-19T09:00:00Z',
    updated_at: '2026-11-23T18:00:00Z',
  },
  {
    id: 110,
    title: 'Ticket list shows wrong status badge color for Reopened',
    description: 'Reopened tickets inherit neutral gray color instead of distinct warning color.',
    reproduction_steps: '1. Reopen ticket\n2. View Issues table',
    issue_type: 'BUG',
    type_display: 'Bug',
    severity: 'LOW',
    severity_display: 'Low',
    priority: 'MEDIUM',
    priority_display: 'Medium',
    status: 'REOPENED',
    status_display: 'Reopened',
    module: 'Issues',
    tags: 'ui,badges',
    project: 2,
    project_name: 'Customer Support Portal',
    project_key: 'CSP',
    reporter: 5,
    reporter_detail: MOCK_USERS[4],
    assignee: 4,
    assignee_detail: MOCK_USERS[3],
    is_duplicate: false,
    created_at: '2026-11-18T13:45:00Z',
    updated_at: '2026-11-29T08:10:00Z',
  },
];

let mockIssuesStore = [...INITIAL_MOCK_ISSUES];

export function getMockIssues() {
  return [...mockIssuesStore];
}

export function addMockIssue(payload, currentUser) {
  const project = MOCK_PROJECTS.find((p) => p.id === Number(payload.project)) || MOCK_PROJECTS[0];
  const assigneeUser = payload.assignee
    ? MOCK_USERS.find((u) => u.id === Number(payload.assignee)) || null
    : null;
  const nextId = mockIssuesStore.reduce((max, item) => Math.max(max, item.id), 100) + 1;
  const now = new Date().toISOString();

  const created = {
    id: nextId,
    title: payload.title,
    description: payload.description || '',
    reproduction_steps: payload.reproduction_steps || '',
    issue_type: payload.issue_type || 'BUG',
    type_display: 'Bug',
    severity: payload.severity || 'MEDIUM',
    severity_display: payload.severity
      ? payload.severity.charAt(0) + payload.severity.slice(1).toLowerCase()
      : 'Medium',
    priority: payload.priority || 'MEDIUM',
    priority_display: payload.priority
      ? payload.priority.charAt(0) + payload.priority.slice(1).toLowerCase()
      : 'Medium',
    status: 'OPEN',
    status_display: 'Open',
    module: payload.module || '',
    tags: payload.tags || '',
    project: project.id,
    project_name: project.name,
    project_key: project.key,
    reporter: currentUser?.id || 4,
    reporter_detail: currentUser || MOCK_USERS[3],
    assignee: assigneeUser ? assigneeUser.id : null,
    assignee_detail: assigneeUser,
    is_duplicate: false,
    created_at: now,
    updated_at: now,
  };

  mockIssuesStore = [created, ...mockIssuesStore];
  return created;
}

const STATUS_LABELS = {
  OPEN: 'Open',
  TRIAGED: 'Triaged',
  IN_PROGRESS: 'In Progress',
  CODE_REVIEW: 'Code Review',
  QA_TESTING: 'QA Testing',
  CLOSED: 'Closed',
  REOPENED: 'Reopened',
};

const SEVERITY_LABELS = {
  CRITICAL: 'Critical',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
  TRIVIAL: 'Trivial',
};

const PRIORITY_LABELS = {
  URGENT: 'Urgent',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
};

export function updateMockIssue(id, patch) {
  const numId = Number(id);
  const index = mockIssuesStore.findIndex((item) => item.id === numId);
  if (index === -1) return null;

  const existing = mockIssuesStore[index];
  const now = new Date().toISOString();
  const next = { ...existing, ...patch, updated_at: now };

  if ('status' in patch) {
    next.status_display = STATUS_LABELS[patch.status] || patch.status;
    if (patch.status === 'CLOSED' && !next.resolved_at) {
      next.resolved_at = now;
    } else if (patch.status === 'REOPENED') {
      next.resolved_at = null;
    }
  }
  if ('severity' in patch) {
    next.severity_display = SEVERITY_LABELS[patch.severity] || patch.severity;
  }
  if ('priority' in patch) {
    next.priority_display = PRIORITY_LABELS[patch.priority] || patch.priority;
  }
  if ('assignee' in patch) {
    const assigneeUser = patch.assignee
      ? MOCK_USERS.find((u) => u.id === Number(patch.assignee)) || null
      : null;
    next.assignee = assigneeUser ? assigneeUser.id : null;
    next.assignee_detail = assigneeUser;
  }
  if ('duplicate_of' in patch) {
    const master = patch.duplicate_of
      ? mockIssuesStore.find((item) => item.id === Number(patch.duplicate_of)) || null
      : null;
    next.duplicate_of = master ? master.id : null;
    next.duplicate_of_title = master ? master.title : null;
  }

  mockIssuesStore = mockIssuesStore.map((item) => (item.id === numId ? next : item));
  return next;
}

export function getMockSummary() {
  const list = mockIssuesStore;
  const countBy = (key, val) => list.filter((item) => item[key] === val).length;

  return {
    total: list.length,
    open: countBy('status', 'OPEN'),
    in_progress: countBy('status', 'IN_PROGRESS'),
    critical: countBy('severity', 'CRITICAL'),
    resolved: countBy('status', 'CLOSED'),
    reopened: countBy('status', 'REOPENED'),
    by_severity: {
      critical: countBy('severity', 'CRITICAL'),
      high: countBy('severity', 'HIGH'),
      medium: countBy('severity', 'MEDIUM'),
      low: countBy('severity', 'LOW'),
      trivial: countBy('severity', 'TRIVIAL'),
    },
    by_status: {
      open: countBy('status', 'OPEN'),
      triaged: countBy('status', 'TRIAGED'),
      in_progress: countBy('status', 'IN_PROGRESS'),
      code_review: countBy('status', 'CODE_REVIEW'),
      qa_testing: countBy('status', 'QA_TESTING'),
      closed: countBy('status', 'CLOSED'),
      reopened: countBy('status', 'REOPENED'),
    },
  };
}
