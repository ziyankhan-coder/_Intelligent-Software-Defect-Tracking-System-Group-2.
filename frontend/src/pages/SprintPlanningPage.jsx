import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Columns3,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { extractApiError } from '../api/axios';
import { getAllIssues, getProjects } from '../api/issues';
import {
  assignIssueToSprint,
  completeSprint,
  createSprint,
  deleteSprint,
  getSprintState,
  startSprint,
} from '../api/sprints';
import { PriorityBadge, SeverityBadge, StatusBadge } from '../components/Badges';
import DataModeBanner from '../components/DataModeBanner';
import EmptyState from '../components/EmptyState';
import { SprintSectionSkeleton } from '../components/LoadingSkeleton';
import UserAvatar from '../components/UserAvatar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useDebounce from '../hooks/useDebounce';

const SPRINT_STATUS_STYLES = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PLANNING: 'bg-blue-50 text-blue-700 border-blue-200',
  COMPLETED: 'bg-slate-100 text-slate-600 border-slate-200',
};

function formatTicketKey(issue) {
  return issue.project_key ? `${issue.project_key}-${issue.id}` : `#${issue.id}`;
}

const IssuePlanningRow = memo(function IssuePlanningRow({
  issue,
  availableSprints,
  currentSprintId,
  onMoveIssue,
  onDragStart,
}) {
  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, issue.id)}
      className="flex cursor-grab flex-col gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 transition-colors hover:border-blue-300 active:cursor-grabbing sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/issues/${issue.id}`}
            className="font-mono text-xs font-bold text-blue-600 hover:underline"
          >
            {formatTicketKey(issue)}
          </Link>
          <StatusBadge status={issue.status} display={issue.status_display} />
          <PriorityBadge priority={issue.priority} display={issue.priority_display} />
          <SeverityBadge severity={issue.severity} display={issue.severity_display} />
          {issue.module && (
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {issue.module}
            </span>
          )}
        </div>
        <Link
          to={`/issues/${issue.id}`}
          className="mt-1 block truncate text-sm font-medium text-slate-900 hover:text-blue-600"
        >
          {issue.title}
        </Link>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
        <UserAvatar user={issue.assignee_detail} size="xs" showName />

        <select
          aria-label={`Move ${formatTicketKey(issue)} to sprint or backlog`}
          value={currentSprintId || ''}
          onChange={(e) => onMoveIssue(issue.id, e.target.value || null)}
          className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
        >
          <option value="">Product Backlog</option>
          {availableSprints.map((sp) => (
            <option key={sp.id} value={sp.id}>
              {sp.name} ({sp.status === 'ACTIVE' ? 'Active' : 'Planned'})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
});

/**
 * Agile Backlog and Sprint Planning View
 */
export default function SprintPlanningPage() {
  const { isDemoMode } = useAuth();
  const toast = useToast();

  const [issues, setIssues] = useState([]);
  const [projects, setProjects] = useState([]);
  const [sprintState, setSprintState] = useState({ sprints: [], assignments: {} });
  const [isMockData, setIsMockData] = useState(isDemoMode);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [projectFilter, setProjectFilter] = useState('');
  const [searchText, setSearchText] = useState('');
  const debouncedSearch = useDebounce(searchText, 250);

  const [showCompleted, setShowCompleted] = useState(false);
  const [dragOverTarget, setDragOverTarget] = useState(null);

  // Create Sprint modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newSprint, setNewSprint] = useState({
    name: '',
    goal: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    projectId: '',
  });

  // Complete Sprint modal state
  const [completingSprint, setCompletingSprint] = useState(null);
  const [incompleteTarget, setIncompleteTarget] = useState('');

  const loadData = useCallback(
    async ({ showFeedback = false } = {}) => {
      setLoading(true);
      setError('');
      try {
        const [issuesRes, projectsRes] = await Promise.all([
          getAllIssues({ isDemoMode }),
          getProjects({ isDemoMode }),
        ]);
        const loadedIssues = issuesRes.data || [];
        setIssues(loadedIssues);
        setProjects(projectsRes.data || []);
        setIsMockData(Boolean(issuesRes.isMock || projectsRes.isMock));
        setSprintState(getSprintState(loadedIssues));
        if (showFeedback) {
          toast.success('Sprint backlog refreshed.');
        }
      } catch (err) {
        const parsed = extractApiError(err, 'Failed to load backlog and sprints.');
        setError(parsed.message);
        if (showFeedback) {
          toast.error(parsed.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [isDemoMode, toast]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredIssues = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return issues.filter((issue) => {
      if (projectFilter && String(issue.project) !== String(projectFilter)) {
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
  }, [issues, projectFilter, debouncedSearch]);

  const assignableSprints = useMemo(
    () => sprintState.sprints.filter((s) => s.status !== 'COMPLETED'),
    [sprintState.sprints]
  );

  const activeAndPlannedSprints = useMemo(() => {
    const order = { ACTIVE: 0, PLANNING: 1 };
    return sprintState.sprints
      .filter((s) => s.status !== 'COMPLETED')
      .sort((a, b) => (order[a.status] ?? 2) - (order[b.status] ?? 2));
  }, [sprintState.sprints]);

  const completedSprints = useMemo(
    () => sprintState.sprints.filter((s) => s.status === 'COMPLETED'),
    [sprintState.sprints]
  );

  const issuesBySprint = useMemo(() => {
    const map = new Map();
    sprintState.sprints.forEach((s) => map.set(s.id, []));
    const backlog = [];

    filteredIssues.forEach((issue) => {
      const sprintId = sprintState.assignments[String(issue.id)];
      if (sprintId && map.has(sprintId)) {
        const sp = sprintState.sprints.find((s) => s.id === sprintId);
        if (sp && sp.status === 'COMPLETED' && issue.status !== 'CLOSED') {
          backlog.push(issue);
        } else {
          map.get(sprintId).push(issue);
        }
      } else {
        backlog.push(issue);
      }
    });

    return { map, backlog };
  }, [filteredIssues, sprintState]);

  const handleMoveIssue = useCallback(
    (issueId, sprintIdOrNull) => {
      const nextState = assignIssueToSprint(issueId, sprintIdOrNull);
      setSprintState(nextState);
      const targetName = sprintIdOrNull
        ? nextState.sprints.find((s) => s.id === sprintIdOrNull)?.name || 'Sprint'
        : 'Product Backlog';
      toast.success(`Moved ticket #${issueId} to ${targetName}.`);
    },
    [toast]
  );

  const handleCreateSprint = useCallback(
    (e) => {
      e.preventDefault();
      if (!newSprint.name.trim()) return;
      const sprintName = newSprint.name.trim();
      const nextState = createSprint(newSprint);
      setSprintState(nextState);
      setCreateOpen(false);
      setNewSprint({
        name: '',
        goal: '',
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        projectId: '',
      });
      toast.success(`Created sprint "${sprintName}".`);
    },
    [newSprint, toast]
  );

  const handleStartSprint = useCallback(
    (sprint) => {
      const alreadyActive = sprintState.sprints.find(
        (s) => s.status === 'ACTIVE' && s.id !== sprint.id
      );
      if (alreadyActive) {
        const msg = `"${alreadyActive.name}" is currently active. Complete it first before starting another sprint.`;
        setError(msg);
        toast.error(msg);
        return;
      }
      setError('');
      const nextState = startSprint(sprint.id);
      setSprintState(nextState);
      toast.success(`Started "${sprint.name}". Visible on the Kanban Board.`);
    },
    [sprintState.sprints, toast]
  );

  const openCompleteModal = useCallback(
    (sprint) => {
      const firstPlanned = sprintState.sprints.find(
        (s) => s.status === 'PLANNING' && s.id !== sprint.id
      );
      setIncompleteTarget(firstPlanned ? firstPlanned.id : '');
      setCompletingSprint(sprint);
    },
    [sprintState.sprints]
  );

  const handleConfirmComplete = useCallback(() => {
    if (!completingSprint) return;
    const nextState = completeSprint(completingSprint.id, {
      incompleteTargetSprintId: incompleteTarget || null,
      issues,
    });
    setSprintState(nextState);
    toast.success(`Completed "${completingSprint.name}".`);
    setCompletingSprint(null);
  }, [completingSprint, incompleteTarget, issues, toast]);

  const handleDeleteSprint = useCallback(
    (sprint) => {
      const nextState = deleteSprint(sprint.id);
      setSprintState(nextState);
      toast.info(`Deleted planned sprint "${sprint.name}" and returned its issues to Backlog.`);
    },
    [toast]
  );

  const handleDragStart = useCallback((e, issueId) => {
    e.dataTransfer.setData('text/plain', String(issueId));
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleDropOnTarget = useCallback(
    (e, targetSprintIdOrNull) => {
      e.preventDefault();
      setDragOverTarget(null);
      const issueId = e.dataTransfer.getData('text/plain');
      if (issueId) {
        handleMoveIssue(Number(issueId), targetSprintIdOrNull);
      }
    },
    [handleMoveIssue]
  );

  const clearFilters = useCallback(() => {
    setSearchText('');
    setProjectFilter('');
  }, []);

  const completingStats = useMemo(() => {
    if (!completingSprint) return { done: 0, incomplete: 0 };
    const sprintIssues = issuesBySprint.map.get(completingSprint.id) || [];
    const done = sprintIssues.filter((i) => i.status === 'CLOSED').length;
    return { done, incomplete: sprintIssues.length - done };
  }, [completingSprint, issuesBySprint]);

  const hasFilters = Boolean(searchText.trim() || projectFilter);

  return (
    <div className="space-y-6">
      <DataModeBanner visible={isMockData} className="" />

      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Agile Backlog &amp; Sprint Planning
            </h1>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              Sprint Store: Local Mock (Issues Live)
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Plan sprints, prioritize defects from the backlog, and launch active work onto the Kanban board.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadData({ showFeedback: true })}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            to="/board"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Columns3 className="h-4 w-4 text-blue-600" />
            <span>Kanban Board</span>
          </Link>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            <span>Create Sprint</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-12">
        <div className="relative md:col-span-8">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            aria-label="Filter backlog and sprint items"
            placeholder="Filter backlog and sprint items by key, title, or module..."
            className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </div>
        <div className="flex gap-2 md:col-span-4">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filter by project"
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.key})
              </option>
            ))}
          </select>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              aria-label="Clear sprint planning filters"
              title="Clear filters"
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
            className="text-red-600 hover:text-red-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Active & Planned Sprints */}
      {loading ? (
        <SprintSectionSkeleton count={2} />
      ) : activeAndPlannedSprints.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No active or planned sprints"
          description="Create a new sprint to organize defects from your product backlog."
          action={
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Sprint</span>
            </button>
          }
        />
      ) : (
        <div className="space-y-5">
          {activeAndPlannedSprints.map((sprint) => {
            const sprintIssues = issuesBySprint.map.get(sprint.id) || [];
            const closedCount = sprintIssues.filter((i) => i.status === 'CLOSED').length;
            const pct =
              sprintIssues.length > 0 ? Math.round((closedCount / sprintIssues.length) * 100) : 0;
            const isDropTarget = dragOverTarget === sprint.id;

            return (
              <section
                key={sprint.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverTarget(sprint.id);
                }}
                onDragLeave={() => setDragOverTarget(null)}
                onDrop={(e) => handleDropOnTarget(e, sprint.id)}
                className={`rounded-xl border bg-white shadow-sm transition-colors ${
                  isDropTarget
                    ? 'border-blue-500 ring-2 ring-blue-100'
                    : sprint.status === 'ACTIVE'
                    ? 'border-emerald-300'
                    : 'border-slate-200'
                }`}
              >
                {/* Sprint Header */}
                <div className="flex flex-col gap-4 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Layers className="h-4 w-4 text-blue-600" />
                      <h2 className="text-base font-bold text-slate-900">{sprint.name}</h2>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          SPRINT_STATUS_STYLES[sprint.status]
                        }`}
                      >
                        {sprint.status}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {sprintIssues.length} issue{sprintIssues.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    {sprint.goal && <p className="text-xs text-slate-600">{sprint.goal}</p>}

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {sprint.startDate} &rarr; {sprint.endDate}
                      </span>
                      <span className="font-medium text-slate-700">
                        Progress: {closedCount}/{sprintIssues.length} closed ({pct}%)
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {sprint.status === 'PLANNING' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleStartSprint(sprint)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Start Sprint</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSprint(sprint)}
                          title="Delete planned sprint"
                          aria-label={`Delete ${sprint.name}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}

                    {sprint.status === 'ACTIVE' && (
                      <>
                        <Link
                          to={`/board?sprint=${sprint.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Columns3 className="h-3.5 w-3.5" />
                          <span>Open Board</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => openCompleteModal(sprint)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Complete Sprint</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="h-1 w-full bg-slate-100">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {/* Sprint Issues */}
                <div className="space-y-2 bg-slate-50/50 p-4">
                  {sprintIssues.length === 0 ? (
                    <EmptyState
                      compact
                      icon={Layers}
                      title="No issues in this sprint yet"
                      description="Drag items from the Product Backlog or use the Move dropdown."
                      className="bg-white"
                    />
                  ) : (
                    sprintIssues.map((issue) => (
                      <IssuePlanningRow
                        key={issue.id}
                        issue={issue}
                        availableSprints={assignableSprints}
                        currentSprintId={sprint.id}
                        onMoveIssue={handleMoveIssue}
                        onDragStart={handleDragStart}
                      />
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Product Backlog */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverTarget('BACKLOG');
        }}
        onDragLeave={() => setDragOverTarget(null)}
        onDrop={(e) => handleDropOnTarget(e, null)}
        className={`rounded-xl border bg-white shadow-sm ${
          dragOverTarget === 'BACKLOG' ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Product Backlog ({issuesBySprint.backlog.length})
            </h2>
            <p className="text-xs text-slate-500">
              Prioritized defects waiting to be scheduled into an upcoming sprint
            </p>
          </div>
          <Link to="/report-bug" className="text-xs font-semibold text-blue-600 hover:underline">
            + Report New Bug
          </Link>
        </div>

        <div className="space-y-2 bg-slate-50/40 p-4">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
            ))
          ) : issuesBySprint.backlog.length === 0 ? (
            <EmptyState
              compact
              icon={Search}
              title="Backlog is empty"
              description={
                hasFilters
                  ? 'No backlog items matched your current search or project filter.'
                  : 'All defects are currently scheduled into sprints.'
              }
              action={
                hasFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Clear filters
                  </button>
                ) : null
              }
              className="bg-white"
            />
          ) : (
            issuesBySprint.backlog.map((issue) => (
              <IssuePlanningRow
                key={issue.id}
                issue={issue}
                availableSprints={assignableSprints}
                currentSprintId=""
                onMoveIssue={handleMoveIssue}
                onDragStart={handleDragStart}
              />
            ))
          )}
        </div>
      </section>

      {/* Completed Sprints Archive */}
      {completedSprints.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <span className="flex items-center gap-2">
              {showCompleted ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
              Completed Sprints ({completedSprints.length})
            </span>
          </button>

          {showCompleted && (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {completedSprints.map((sp) => {
                const count = (issuesBySprint.map.get(sp.id) || []).length;
                return (
                  <div
                    key={sp.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{sp.name}</p>
                      <p className="text-slate-500">
                        {sp.startDate} &rarr; {sp.endDate} • {count} closed issue
                        {count === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600">
                      COMPLETED
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Create Sprint Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={() => setCreateOpen(false)}
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">Create New Sprint</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSprint} className="mt-4 space-y-4">
              <div>
                <label htmlFor="sprint-name" className="block text-sm font-medium text-slate-700">
                  Sprint Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="sprint-name"
                  type="text"
                  required
                  value={newSprint.name}
                  onChange={(e) => setNewSprint((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g., Sprint 3 — Security & Performance"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label htmlFor="sprint-goal" className="block text-sm font-medium text-slate-700">
                  Sprint Goal
                </label>
                <textarea
                  id="sprint-goal"
                  rows={2}
                  value={newSprint.goal}
                  onChange={(e) => setNewSprint((p) => ({ ...p, goal: e.target.value }))}
                  placeholder="Key deliverable or focus for this iteration..."
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sprint-start" className="block text-sm font-medium text-slate-700">
                    Start Date
                  </label>
                  <input
                    id="sprint-start"
                    type="date"
                    value={newSprint.startDate}
                    onChange={(e) => setNewSprint((p) => ({ ...p, startDate: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="sprint-end" className="block text-sm font-medium text-slate-700">
                    End Date
                  </label>
                  <input
                    id="sprint-end"
                    type="date"
                    value={newSprint.endDate}
                    onChange={(e) => setNewSprint((p) => ({ ...p, endDate: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Create Sprint
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Complete Sprint Modal */}
      {completingSprint && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={() => setCompletingSprint(null)}
          />
          <div className="relative z-10 w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Complete {completingSprint.name}
            </h2>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-2xl font-bold text-emerald-700">{completingStats.done}</p>
                <p className="text-xs font-medium text-emerald-800">Closed Issues</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="text-2xl font-bold text-amber-700">{completingStats.incomplete}</p>
                <p className="text-xs font-medium text-amber-800">Open / Incomplete</p>
              </div>
            </div>

            {completingStats.incomplete > 0 && (
              <div>
                <label
                  htmlFor="incomplete-target"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Move {completingStats.incomplete} incomplete issue
                  {completingStats.incomplete === 1 ? '' : 's'} to:
                </label>
                <select
                  id="incomplete-target"
                  value={incompleteTarget}
                  onChange={(e) => setIncompleteTarget(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">Product Backlog</option>
                  {sprintState.sprints
                    .filter((s) => s.status === 'PLANNING' && s.id !== completingSprint.id)
                    .map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setCompletingSprint(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmComplete}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Complete Sprint
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
