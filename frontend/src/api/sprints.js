/**
 * Milestone 2 Sprint Planning Store (Local Persistent Fallback)
 * Backend `apps/sprints` is a placeholder in Milestone 1, so Sprint metadata and
 * Sprint-to-Issue assignments are persisted locally while Issue records & status
 * transitions sync directly with the live Django `/api/v1/bugs/` API.
 */
const SPRINTS_STORAGE_KEY = 'bugflow_m2_sprints_v1';

function isoDateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function readSprintStore() {
  try {
    const raw = localStorage.getItem(SPRINTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSprintStore(state) {
  try {
    localStorage.setItem(SPRINTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Seed realistic initial sprints using actual issues returned by the backend (or mock store).
 */
export function ensureSprintsInitialized(issues = []) {
  const existing = readSprintStore();
  if (existing && Array.isArray(existing.sprints)) {
    return existing;
  }

  const activeIssueIds = [];
  const plannedIssueIds = [];

  issues.forEach((issue, idx) => {
    if (['IN_PROGRESS', 'CODE_REVIEW', 'QA_TESTING', 'REOPENED'].includes(issue.status)) {
      if (activeIssueIds.length < 14) activeIssueIds.push(issue.id);
    } else if (issue.status === 'TRIAGED' && activeIssueIds.length < 14) {
      activeIssueIds.push(issue.id);
    } else if (idx < 24 && plannedIssueIds.length < 8) {
      plannedIssueIds.push(issue.id);
    }
  });

  // Guarantee active sprint isn't empty when issues exist
  if (activeIssueIds.length === 0 && issues.length > 0) {
    issues.slice(0, Math.min(6, issues.length)).forEach((i) => activeIssueIds.push(i.id));
  }

  const assignments = {};
  activeIssueIds.forEach((id) => {
    assignments[String(id)] = 'sprint-1';
  });
  plannedIssueIds.forEach((id) => {
    if (!assignments[String(id)]) {
      assignments[String(id)] = 'sprint-2';
    }
  });

  const initialState = {
    sprints: [
      {
        id: 'sprint-1',
        name: 'Sprint 1 — Core Defect Stabilization',
        goal: 'Resolve high-severity Auth, API, and Dashboard blockers ahead of Milestone 2 release.',
        status: 'ACTIVE',
        startDate: isoDateOffset(-5),
        endDate: isoDateOffset(9),
        projectId: null,
        createdAt: new Date(Date.now() - 5 * 86400000).toISOString(),
        startedAt: new Date(Date.now() - 5 * 86400000).toISOString(),
        completedAt: null,
      },
      {
        id: 'sprint-2',
        name: 'Sprint 2 — AI Triage & Collaboration Rollout',
        goal: 'Ship duplicate detection, developer recommendation, and sprint workflow enhancements.',
        status: 'PLANNING',
        startDate: isoDateOffset(10),
        endDate: isoDateOffset(24),
        projectId: null,
        createdAt: new Date().toISOString(),
        startedAt: null,
        completedAt: null,
      },
    ],
    assignments,
  };

  writeSprintStore(initialState);
  return initialState;
}

export function getSprintState(issues = []) {
  return ensureSprintsInitialized(issues);
}

export function createSprint({ name, goal, startDate, endDate, projectId = null }) {
  const state = ensureSprintsInitialized();
  const sprint = {
    id: `sprint-${Date.now()}`,
    name: name.trim(),
    goal: goal.trim(),
    status: 'PLANNING',
    startDate: startDate || isoDateOffset(0),
    endDate: endDate || isoDateOffset(14),
    projectId: projectId ? Number(projectId) : null,
    createdAt: new Date().toISOString(),
    startedAt: null,
    completedAt: null,
  };
  const next = {
    ...state,
    sprints: [...state.sprints, sprint],
  };
  writeSprintStore(next);
  return next;
}

export function startSprint(sprintId) {
  const state = ensureSprintsInitialized();
  const now = new Date().toISOString();
  const next = {
    ...state,
    sprints: state.sprints.map((s) => {
      if (s.id === sprintId) {
        return { ...s, status: 'ACTIVE', startedAt: now };
      }
      return s;
    }),
  };
  writeSprintStore(next);
  return next;
}

export function completeSprint(sprintId, { incompleteTargetSprintId = null, issues = [] } = {}) {
  const state = ensureSprintsInitialized(issues);
  const now = new Date().toISOString();

  const issueStatusMap = new Map(issues.map((i) => [String(i.id), i.status]));
  const nextAssignments = { ...state.assignments };

  Object.entries(nextAssignments).forEach(([issueId, assignedSprint]) => {
    if (assignedSprint === sprintId) {
      const st = issueStatusMap.get(issueId);
      if (st && st !== 'CLOSED') {
        if (incompleteTargetSprintId) {
          nextAssignments[issueId] = incompleteTargetSprintId;
        } else {
          delete nextAssignments[issueId];
        }
      }
    }
  });

  const next = {
    sprints: state.sprints.map((s) =>
      s.id === sprintId ? { ...s, status: 'COMPLETED', completedAt: now } : s
    ),
    assignments: nextAssignments,
  };
  writeSprintStore(next);
  return next;
}

export function deleteSprint(sprintId) {
  const state = ensureSprintsInitialized();
  const nextAssignments = { ...state.assignments };
  Object.entries(nextAssignments).forEach(([issueId, assignedSprint]) => {
    if (assignedSprint === sprintId) {
      delete nextAssignments[issueId];
    }
  });

  const next = {
    sprints: state.sprints.filter((s) => s.id !== sprintId),
    assignments: nextAssignments,
  };
  writeSprintStore(next);
  return next;
}

export function assignIssueToSprint(issueId, sprintIdOrNull) {
  const state = ensureSprintsInitialized();
  const nextAssignments = { ...state.assignments };
  if (sprintIdOrNull) {
    nextAssignments[String(issueId)] = sprintIdOrNull;
  } else {
    delete nextAssignments[String(issueId)];
  }
  const next = {
    ...state,
    assignments: nextAssignments,
  };
  writeSprintStore(next);
  return next;
}

export function getSprintForIssue(issueId) {
  const state = readSprintStore();
  if (!state) return null;
  const sprintId = state.assignments?.[String(issueId)];
  if (!sprintId) return null;
  return state.sprints?.find((s) => s.id === sprintId) || null;
}
