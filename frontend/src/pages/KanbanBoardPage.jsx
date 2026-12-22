import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Layers,
  PlusCircle,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { extractApiError } from '../api/axios';
import { appendIssueActivity } from '../api/collaboration';
import { getAllIssues, getAssignableUsers, getProjects, patchIssue } from '../api/issues';
import { getSprintState } from '../api/sprints';
import { PriorityBadge, SeverityBadge } from '../components/Badges';
import DataModeBanner from '../components/DataModeBanner';
import UserAvatar, { getPersonDisplayName } from '../components/UserAvatar';
import { ISSUE_PRIORITIES, ISSUE_STATUSES, formatLabel } from '../constants/issueOptions';
import { KANBAN_COLUMNS } from '../constants/workflow';
import { useAuth } from '../context/AuthContext';

function formatTicketKey(issue) {
  return issue.project_key ? `${issue.project_key}-${issue.id}` : `#${issue.id}`;
}

/**
 * Interactive Sprint Kanban Board (Milestone 2 - Feature 6)
 */
export default function KanbanBoardPage() {
  const { user, isDemoMode } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [issues, setIssues] = useState([]);
  const [projects, setProjects] = useState([]);
  const [teamUsers, setTeamUsers] = useState([]);
  const [sprintState, setSprintState] = useState({ sprints: [], assignments: {} });

  const [selectedSprintId, setSelectedSprintId] = useState(searchParams.get('sprint') || 'ACTIVE');
  const [searchText, setSearchText] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');

  const [loading, setLoading] = useState(true);
  const [isMockData, setIsMockData] = useState(isDemoMode);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dragOverColumn, setDragOverColumn] = useState(null);
  const [updatingIssueId, setUpdatingIssueId] = useState(null);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [issuesRes, projectsRes, usersRes] = await Promise.all([
        getAllIssues({ isDemoMode, maxPages: Infinity }),
        getProjects({ isDemoMode }),
        getAssignableUsers({ isDemoMode }),
      ]);

      if (!isDemoMode && (issuesRes.isMock || projectsRes.isMock)) {
        setError('The backend is unavailable. Refresh to load the shared board.');
        return;
      }
      const loadedIssues = issuesRes.data || [];
      const nextSprintState = await getSprintState(loadedIssues, { isDemoMode });
      setIssues(loadedIssues);
      setProjects(projectsRes.data || []);
      setTeamUsers(usersRes.data || []);
      setIsMockData(Boolean(issuesRes.isMock || projectsRes.isMock));

      setSprintState(nextSprintState);
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to load Kanban board.');
      setError(parsed.message);
    } finally {
      setLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const activeSprint = useMemo(
    () => sprintState.sprints.find((sprint) => (
      sprint.status === 'ACTIVE' && (!projectFilter || !sprint.projectId || String(sprint.projectId) === projectFilter)
    )) || null,
    [sprintState.sprints, projectFilter]
  );

  const resolvedSprint = useMemo(() => {
    if (selectedSprintId === 'ALL') return null;
    if (selectedSprintId === 'ACTIVE') return activeSprint;
    return sprintState.sprints.find((s) => s.id === selectedSprintId) || activeSprint || null;
  }, [selectedSprintId, sprintState.sprints, activeSprint]);

  const boardIssues = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return issues.filter((issue) => {
      if (resolvedSprint && selectedSprintId !== 'ALL') {
        if (sprintState.assignments[String(issue.id)] !== resolvedSprint.id) {
          return false;
        }
      }
      if (projectFilter && String(issue.project) !== String(projectFilter)) {
        return false;
      }
      if (priorityFilter && issue.priority !== priorityFilter) {
        return false;
      }
      if (assigneeFilter === 'UNASSIGNED' && issue.assignee) {
        return false;
      }
      if (
        assigneeFilter &&
        assigneeFilter !== 'UNASSIGNED' &&
        String(issue.assignee || '') !== String(assigneeFilter)
      ) {
        return false;
      }
      if (q) {
        const key = formatTicketKey(issue).toLowerCase();
        const match =
          key.includes(q) ||
          issue.title.toLowerCase().includes(q) ||
          (issue.module || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    issues,
    resolvedSprint,
    selectedSprintId,
    sprintState.assignments,
    projectFilter,
    priorityFilter,
    assigneeFilter,
    searchText,
  ]);

  const issuesByStatus = useMemo(() => {
    const grouped = new Map();
    KANBAN_COLUMNS.forEach((col) => grouped.set(col.status, []));
    boardIssues.forEach((issue) => {
      const list = grouped.get(issue.status);
      if (list) {
        list.push(issue);
      } else {
        grouped.get('OPEN')?.push(issue);
      }
    });
    return grouped;
  }, [boardIssues]);

  const handleMoveCard = async (issue, targetStatus) => {
    if (!issue || issue.status === targetStatus) return;
    setError('');
    setNotice('');

    const prevStatus = issue.status;
    const prevLabel = formatLabel(ISSUE_STATUSES, prevStatus, issue.status_display);
    const nextLabel = formatLabel(ISSUE_STATUSES, targetStatus, targetStatus);

    // Optimistic update
    setUpdatingIssueId(issue.id);
    setIssues((prev) =>
      prev.map((item) =>
        item.id === issue.id
          ? { ...item, status: targetStatus, status_display: nextLabel }
          : item
      )
    );

    try {
      const res = await patchIssue({
        isDemoMode,
        id: issue.id,
        payload: { status: targetStatus },
      });
      if (res.data) {
        setIssues((prev) =>
          prev.map((item) => (item.id === issue.id ? res.data : item))
        );
      }
      appendIssueActivity(res.data || issue, {
        type: 'STATUS_CHANGED',
        actor: user,
        summary: `moved ticket on Kanban board to ${nextLabel}`,
        detail: `${prevLabel} → ${nextLabel}`,
      });
      setNotice(`Moved ${formatTicketKey(issue)} to ${nextLabel}.`);
    } catch (err) {
      // Revert optimistic move
      setIssues((prev) =>
        prev.map((item) =>
          item.id === issue.id
            ? { ...item, status: prevStatus, status_display: prevLabel }
            : item
        )
      );
      const parsed = extractApiError(err, 'Unable to update issue status.');
      setError(parsed.message);
    } finally {
      setUpdatingIssueId(null);
    }
  };

  const handleDragStart = (e, issueId) => {
    e.dataTransfer.setData('text/plain', String(issueId));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnColumn = (e, targetStatus) => {
    e.preventDefault();
    setDragOverColumn(null);
    const rawId = e.dataTransfer.getData('text/plain');
    if (!rawId) return;
    const droppedIssue = issues.find((i) => String(i.id) === String(rawId));
    if (droppedIssue) {
      handleMoveCard(droppedIssue, targetStatus);
    }
  };

  const closedCount = (issuesByStatus.get('CLOSED') || []).length;
  const completionPct =
    boardIssues.length > 0 ? Math.round((closedCount / boardIssues.length) * 100) : 0;

  return (
    <div className="space-y-5">
      <DataModeBanner visible={isMockData} />

      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Sprint Kanban Board
            </h1>
            {resolvedSprint && selectedSprintId !== 'ALL' && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                <Layers className="h-3 w-3" />
                {resolvedSprint.status}
              </span>
            )}
          </div>
          {resolvedSprint && selectedSprintId !== 'ALL' ? (
            <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">{resolvedSprint.name}</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {resolvedSprint.startDate} &rarr; {resolvedSprint.endDate}
              </span>
              <span>
                {closedCount}/{boardIssues.length} closed ({completionPct}%)
              </span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-slate-600">
              Drag and drop defect cards across workflow columns to transition status in real time.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select sprint view"
            value={selectedSprintId === 'ALL' || sprintState.sprints.some((sprint) => sprint.id === selectedSprintId)
              ? selectedSprintId : 'ACTIVE'}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedSprintId(val);
              if (val && val !== 'ALL') {
                setSearchParams({ sprint: val }, { replace: true });
              } else {
                setSearchParams({}, { replace: true });
              }
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-sm focus:border-blue-600 focus:outline-none"
          >
            <option value="ACTIVE">Active Sprint</option>
            {sprintState.sprints.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name} ({sp.status})
              </option>
            ))}
            <option value="ALL">All Issues (Full Board)</option>
          </select>

          <Link
            to="/backlog"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Sprint Planning</span>
          </Link>

          <button
            type="button"
            onClick={loadBoard}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <Link
            to="/report-bug"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Report Bug</span>
          </Link>
        </div>
      </div>

      {/* Filters & Assignee Avatar Pills */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search cards by key, title, or module..."
              className="block w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              aria-label="Filter board by project"
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.key})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              aria-label="Filter board by priority"
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
            >
              <option value="">All Priorities</option>
              {ISSUE_PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Assignee Avatar Filter Strip */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-xs font-semibold text-slate-500 mr-1">Assignees:</span>
          <button
            type="button"
            onClick={() => setAssigneeFilter('')}
            className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
              assigneeFilter === ''
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setAssigneeFilter(assigneeFilter === 'UNASSIGNED' ? '' : 'UNASSIGNED')}
            className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
              assigneeFilter === 'UNASSIGNED'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Unassigned
          </button>
          {teamUsers.map((member) => {
            const active = String(assigneeFilter) === String(member.id);
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => setAssigneeFilter(active ? '' : String(member.id))}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <UserAvatar user={member} size="xs" />
                <span>{getPersonDisplayName(member).split(' ')[0]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError('')} className="text-red-600 hover:text-red-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-700 hover:text-emerald-950">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Horizontal Scrollable Workflow Columns */}
      <div className="overflow-x-auto pb-4">
        <div className="flex gap-4 min-w-max">
          {KANBAN_COLUMNS.map((col) => {
            const colIssues = issuesByStatus.get(col.status) || [];
            const isDragOver = dragOverColumn === col.status;

            return (
              <div
                key={col.status}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverColumn(col.status);
                }}
                onDragLeave={() => setDragOverColumn(null)}
                onDrop={(e) => handleDropOnColumn(e, col.status)}
                className={`flex w-72 shrink-0 flex-col rounded-xl border border-t-4 bg-slate-100/80 ${
                  col.headerAccent
                } ${isDragOver ? 'border-blue-500 bg-blue-50/50 ring-2 ring-blue-200' : 'border-slate-200'}`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between border-b border-slate-200/80 bg-white/80 px-3.5 py-3 rounded-t-lg">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${col.dotClass}`} />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      {col.label}
                    </h2>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${col.badgeClass}`}
                  >
                    {colIssues.length}
                  </span>
                </div>

                {/* Cards Stack */}
                <div className="flex-1 space-y-2.5 p-2.5 min-h-[340px]">
                  {loading ? (
                    Array.from({ length: 2 }).map((_, idx) => (
                      <div key={idx} className="h-28 animate-pulse rounded-xl bg-white" />
                    ))
                  ) : colIssues.length === 0 ? (
                    <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-slate-300/80 px-3 text-center text-xs text-slate-400">
                      Drop issue here to move to {col.label}
                    </div>
                  ) : (
                    colIssues.map((issue) => (
                      <article
                        key={issue.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, issue.id)}
                        className={`rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition-all hover:border-blue-300 hover:shadow cursor-grab active:cursor-grabbing ${
                          updatingIssueId === issue.id ? 'opacity-60' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            to={`/issues/${issue.id}`}
                            className="font-mono text-xs font-bold text-blue-600 hover:underline"
                          >
                            {formatTicketKey(issue)}
                          </Link>
                          <div className="flex items-center gap-1.5">
                            {issue.is_duplicate && (
                              <span
                                title="Marked as duplicate"
                                className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 border border-rose-200"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                Dup
                              </span>
                            )}
                            {issue.module && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                {issue.module}
                              </span>
                            )}
                          </div>
                        </div>

                        <Link
                          to={`/issues/${issue.id}`}
                          className="mt-2 block text-sm font-semibold text-slate-900 line-clamp-2 hover:text-blue-600"
                        >
                          {issue.title}
                        </Link>

                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          <PriorityBadge
                            priority={issue.priority}
                            display={issue.priority_display}
                          />
                          <SeverityBadge
                            severity={issue.severity}
                            display={issue.severity_display}
                          />
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                          <UserAvatar user={issue.assignee_detail} size="xs" showName />

                          <select
                            aria-label={`Change status for ${formatTicketKey(issue)}`}
                            value={issue.status}
                            disabled={updatingIssueId === issue.id}
                            onChange={(e) => handleMoveCard(issue, e.target.value)}
                            className="max-w-[110px] rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                          >
                            {KANBAN_COLUMNS.map((opt) => (
                              <option key={opt.status} value={opt.status}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
