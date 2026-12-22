import api from './axios';
import * as demo from './demoSprints';

function toSprint(data) {
  return {
    id: String(data.id),
    name: data.name,
    goal: data.goal,
    status: data.status,
    startDate: data.start_date,
    endDate: data.end_date,
    projectId: data.project,
    canManage: data.can_manage,
  };
}

export async function getSprintState(issues, { isDemoMode = false } = {}) {
  if (isDemoMode) return demo.getSprintState(issues);

  const sprints = [];
  let page = 1;
  let hasNext = true;
  while (hasNext) {
    const { data } = await api.get('/sprints/', { params: { page } });
    sprints.push(...data.results.map(toSprint));
    hasNext = Boolean(data.next);
    page += 1;
  }
  const assignments = Object.fromEntries(
    issues.filter((issue) => issue.sprint != null).map((issue) => [issue.id, String(issue.sprint)])
  );
  return { sprints, assignments };
}

export function createSprint(sprint, { isDemoMode = false } = {}) {
  if (isDemoMode) return demo.createSprint(sprint);
  return api.post('/sprints/', {
    project: Number(sprint.projectId),
    name: sprint.name.trim(),
    goal: sprint.goal.trim(),
    start_date: sprint.startDate,
    end_date: sprint.endDate,
  });
}

export function startSprint(id, { isDemoMode = false } = {}) {
  return isDemoMode ? demo.startSprint(id) : api.post(`/sprints/${id}/start/`);
}

export function completeSprint(id, { isDemoMode = false, incompleteTargetSprintId, issues } = {}) {
  if (isDemoMode) return demo.completeSprint(id, { incompleteTargetSprintId, issues });
  return api.post(`/sprints/${id}/complete/`, {
    target_sprint: incompleteTargetSprintId ? Number(incompleteTargetSprintId) : null,
  });
}

export function deleteSprint(id, { isDemoMode = false } = {}) {
  return isDemoMode ? demo.deleteSprint(id) : api.delete(`/sprints/${id}/`);
}

export function assignIssueToSprint(id, sprintId, { isDemoMode = false } = {}) {
  if (isDemoMode) return demo.assignIssueToSprint(id, sprintId);
  return api.patch(`/sprints/issues/${id}/`, { sprint: sprintId ? Number(sprintId) : null });
}

export function getSprintForIssue(issue, { isDemoMode = false } = {}) {
  if (isDemoMode) return demo.getSprintForIssue(issue.id);
  return issue.sprint == null ? null : { id: String(issue.sprint), name: issue.sprint_name };
}
