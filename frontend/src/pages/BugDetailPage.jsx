import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  GitBranch,
  Globe,
  Layers,
  RefreshCw,
  Tag,
} from 'lucide-react';
import { extractApiError } from '../api/axios';
import {
  addIssueAttachment,
  addIssueComment,
  appendIssueActivity,
  deleteIssueAttachment,
  deleteIssueComment,
  getIssueCollaborationData,
} from '../api/collaboration';
import { getAllIssues, getAssignableUsers, getIssueById, patchIssue } from '../api/issues';
import { getSprintForIssue } from '../api/sprints';
import ActivityTimeline from '../components/ActivityTimeline';
import AiTriagePanel from '../components/AiTriagePanel';
import AttachmentsWidget from '../components/AttachmentsWidget';
import { PriorityBadge, SeverityBadge, StatusBadge } from '../components/Badges';
import BugGitHubStatus from '../components/BugGitHubStatus';
import CommentsPanel from '../components/CommentsPanel';
import DataModeBanner from '../components/DataModeBanner';
import DuplicateWarningBanner from '../components/DuplicateWarningBanner';
import UserAvatar, { getPersonDisplayName } from '../components/UserAvatar';
import { ISSUE_PRIORITIES, ISSUE_SEVERITIES, ISSUE_STATUSES, formatLabel } from '../constants/issueOptions';
import { WORKFLOW_TRANSITIONS, findPotentialDuplicates } from '../constants/workflow';
import { useAuth } from '../context/AuthContext';

const TRANSITION_BUTTON_STYLES = {
  sky: 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100',
  amber: 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100',
  purple: 'border-purple-300 bg-purple-50 text-purple-800 hover:bg-purple-100',
  cyan: 'border-cyan-300 bg-cyan-50 text-cyan-800 hover:bg-cyan-100',
  emerald: 'border-emerald-300 bg-emerald-600 text-white hover:bg-emerald-700',
  rose: 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100',
  slate: 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100',
};

function formatDateTime(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function BugDetailPage() {
  const { id } = useParams();
  const { user, isDemoMode } = useAuth();

  const [issue, setIssue] = useState(null);
  const [assignees, setAssignees] = useState([]);
  const [projectIssues, setProjectIssues] = useState([]);
  const [collab, setCollab] = useState({ comments: [], attachments: [], activity: [] });
  const [assignedSprint, setAssignedSprint] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isMockData, setIsMockData] = useState(isDemoMode);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [dismissedDupWarning, setDismissedDupWarning] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setActionError('');
    try {
      const res = await getIssueById({ isDemoMode, id });
      if (!res.data) {
        setLoadError(`Issue #${id} could not be found.`);
        setIssue(null);
        return;
      }

      const loadedIssue = res.data;
      setIssue(loadedIssue);
      setIsMockData(Boolean(res.isMock));
      setCollab(getIssueCollaborationData(loadedIssue));
      setAssignedSprint(getSprintForIssue(loadedIssue.id));

      const [membersRes, allIssuesRes] = await Promise.all([
        getAssignableUsers({ isDemoMode, projectId: loadedIssue.project }),
        getAllIssues({ isDemoMode, params: { project: loadedIssue.project } }),
      ]);
      setAssignees(membersRes.data || []);
      setProjectIssues(allIssuesRes.data || []);
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to load bug details.');
      setLoadError(parsed.message);
    } finally {
      setLoading(false);
    }
  }, [id, isDemoMode]);

  useEffect(() => {
    setDismissedDupWarning(false);
    setActionNotice('');
    loadDetail();
  }, [loadDetail]);

  const potentialDuplicates = useMemo(() => {
    if (!issue || issue.is_duplicate || dismissedDupWarning) return [];
    return findPotentialDuplicates({
      title: issue.title,
      description: issue.description,
      issues: projectIssues,
      excludeId: issue.id,
      projectId: issue.project,
      limit: 2,
    });
  }, [issue, projectIssues, dismissedDupWarning]);

  const applyPatch = async (payload, activityMeta) => {
    if (!issue) return;
    setSaving(true);
    setActionError('');
    setActionNotice('');
    try {
      const res = await patchIssue({ isDemoMode, id: issue.id, payload });
      if (res.data) {
        setIssue(res.data);
      }
      if (activityMeta) {
        const nextBucket = appendIssueActivity(res.data || issue, {
          ...activityMeta,
          actor: user,
        });
        if (nextBucket) setCollab(nextBucket);
      }
      setActionNotice(activityMeta?.notice || 'Ticket updated.');
    } catch (err) {
      const parsed = extractApiError(err, 'Unable to update ticket.');
      setActionError(parsed.message);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusTransition = (targetStatus) => {
    const prevLabel = formatLabel(ISSUE_STATUSES, issue.status, issue.status_display);
    const nextLabel = formatLabel(ISSUE_STATUSES, targetStatus, targetStatus);
    applyPatch(
      { status: targetStatus },
      {
        type: 'STATUS_CHANGED',
        summary: `transitioned status to ${nextLabel}`,
        detail: `${prevLabel} → ${nextLabel}`,
        notice: `Status updated to ${nextLabel}.`,
      }
    );
  };

  const handleAssigneeChange = (newAssigneeId) => {
    const parsedId = newAssigneeId ? Number(newAssigneeId) : null;
    const prevName = getPersonDisplayName(issue.assignee_detail);
    const nextUser = parsedId
      ? assignees.find((u) => Number(u.id) === parsedId) || null
      : null;
    const nextName = getPersonDisplayName(nextUser);

    applyPatch(
      { assignee: parsedId },
      {
        type: 'ASSIGNED',
        summary: parsedId ? `assigned ticket to ${nextName}` : 'unassigned the ticket',
        detail: `${prevName} → ${nextName}`,
        notice: parsedId ? `Assigned to ${nextName}.` : 'Ticket unassigned.',
      }
    );
  };

  const handlePriorityChange = (nextPriority) => {
    const prevLabel = formatLabel(ISSUE_PRIORITIES, issue.priority);
    const nextLabel = formatLabel(ISSUE_PRIORITIES, nextPriority);
    applyPatch(
      { priority: nextPriority },
      {
        type: 'PRIORITY_CHANGED',
        summary: `changed priority to ${nextLabel}`,
        detail: `${prevLabel} → ${nextLabel}`,
        notice: `Priority updated to ${nextLabel}.`,
      }
    );
  };

  const handleSeverityChange = (nextSeverity) => {
    const prevLabel = formatLabel(ISSUE_SEVERITIES, issue.severity);
    const nextLabel = formatLabel(ISSUE_SEVERITIES, nextSeverity);
    applyPatch(
      { severity: nextSeverity },
      {
        type: 'SEVERITY_CHANGED',
        summary: `changed severity to ${nextLabel}`,
        detail: `${prevLabel} → ${nextLabel}`,
        notice: `Severity updated to ${nextLabel}.`,
      }
    );
  };

  const handleMarkDuplicate = (masterIssue) => {
    applyPatch(
      { is_duplicate: true, duplicate_of: masterIssue.id },
      {
        type: 'DUPLICATE_MARKED',
        summary: `marked ticket as duplicate of #${masterIssue.id}`,
        detail: masterIssue.title,
        notice: `Linked as duplicate of #${masterIssue.id}.`,
      }
    );
  };

  const handleUnmarkDuplicate = () => {
    applyPatch(
      { is_duplicate: false, duplicate_of: null },
      {
        type: 'DUPLICATE_UNMARKED',
        summary: 'removed duplicate link',
        notice: 'Duplicate marker removed.',
      }
    );
  };

  const handleAcceptAiDeveloper = async (recommendedDev, triageResult) => {
    const nextName = getPersonDisplayName(recommendedDev);
    await applyPatch(
      { assignee: Number(recommendedDev.id) },
      {
        type: 'AI_TRIAGE_APPLIED',
        summary: `accepted AI developer recommendation (${nextName})`,
        detail: `${triageResult?.recommendation?.confidence || 90}% match — ${triageResult?.recommendation?.reason || 'AI Triage'}`,
        notice: `Assigned to AI recommended developer: ${nextName}.`,
      }
    );
  };

  const handleAddComment = ({ body, parentId }) => {
    if (!issue) return;
    const nextBucket = addIssueComment(issue, { body, parentId, author: user });
    setCollab(nextBucket);
  };

  const handleDeleteComment = (commentId) => {
    if (!issue) return;
    const nextBucket = deleteIssueComment(issue.id, commentId);
    if (nextBucket) setCollab(nextBucket);
  };

  const handleAddAttachment = (attachment) => {
    if (!issue) return;
    const nextBucket = addIssueAttachment(issue, attachment, user);
    setCollab(nextBucket);
  };

  const handleDeleteAttachment = (attachmentId) => {
    if (!issue) return;
    const nextBucket = deleteIssueAttachment(issue.id, attachmentId);
    if (nextBucket) setCollab(nextBucket);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-200" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="h-56 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-48 animate-pulse rounded-xl bg-slate-200" />
          </div>
          <div className="h-96 animate-pulse rounded-xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (loadError || !issue) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 py-8">
        <Link
          to="/issues"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Issues</span>
        </Link>
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          <p className="font-semibold">Unable to load bug ticket</p>
          <p className="mt-1">{loadError || 'Ticket not found.'}</p>
        </div>
      </div>
    );
  }

  const ticketKey = issue.project_key ? `${issue.project_key}-${issue.id}` : `#${issue.id}`;
  const transitions = WORKFLOW_TRANSITIONS[issue.status] || [];
  const isDeveloper = user?.role === 'DEVELOPER';
  const tags = issue.tags
    ? issue.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  return (
    <div className="space-y-6">
      <DataModeBanner visible={isMockData} />

      {/* Breadcrumb & Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
            <Link
              to="/issues"
              className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-600"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Issues</span>
            </Link>
            <span>/</span>
            <span className="rounded-md bg-slate-200/80 px-2 py-0.5 font-mono font-bold text-slate-800">
              {ticketKey}
            </span>
            {issue.project_name && (
              <>
                <span>•</span>
                <span>{issue.project_name}</span>
              </>
            )}
            {issue.type_display && (
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                {issue.type_display}
              </span>
            )}
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {issue.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <StatusBadge status={issue.status} display={issue.status_display} />
            <SeverityBadge severity={issue.severity} display={issue.severity_display} />
            <PriorityBadge priority={issue.priority} display={issue.priority_display} />
            {assignedSprint && (
              <Link
                to="/board"
                className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <Layers className="h-3 w-3" />
                <span>{assignedSprint.name}</span>
              </Link>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadDetail}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${saving ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            to="/board"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>Kanban Board</span>
          </Link>
        </div>
      </div>

      {/* Feedback Alerts */}
      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{actionError}</span>
        </div>
      )}

      {actionNotice && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Duplicate Bug Warning Banner */}
      <DuplicateWarningBanner
        confirmedDuplicateOf={issue.is_duplicate ? issue.duplicate_of : null}
        confirmedTitle={issue.duplicate_of_title}
        matches={potentialDuplicates}
        onMarkDuplicate={handleMarkDuplicate}
        onUnmarkDuplicate={handleUnmarkDuplicate}
        onDismiss={() => setDismissedDupWarning(true)}
        saving={saving}
      />

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 Columns: Ticket Content, Attachments, Comments, Timeline */}
        <div className="space-y-6 lg:col-span-2">
          {/* Description & Reproduction Steps */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Description
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-800">
                {issue.description || 'No description provided.'}
              </p>
            </div>

            <div className="border-t border-slate-100 pt-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Reproduction Steps
              </h2>
              <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm whitespace-pre-line leading-relaxed text-slate-700">
                {issue.reproduction_steps || 'No reproduction steps provided.'}
              </div>
            </div>

            {tags.length > 0 && (
              <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center gap-2">
                <Tag className="h-3.5 w-3.5 text-slate-400" />
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Linked GitHub Commits & Pull Requests */}
          <BugGitHubStatus
            issueId={issue.id}
            ticketKey={ticketKey}
            isDemoMode={isDemoMode}
          />

          {/* Screenshot & Error Log Upload Widget */}
          <AttachmentsWidget
            attachments={collab.attachments}
            onAddAttachment={handleAddAttachment}
            onDeleteAttachment={handleDeleteAttachment}
          />

          {/* Threaded Comments Panel */}
          <CommentsPanel
            comments={collab.comments}
            currentUser={user}
            onAddComment={handleAddComment}
            onDeleteComment={handleDeleteComment}
          />

          {/* Chronological Activity Timeline */}
          <ActivityTimeline events={collab.activity} />
        </div>

        {/* Right Column: Status Transitions, Assignee/Metadata Controls, AI Triage */}
        <aside className="space-y-6">
          {/* Status Transition Buttons */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Workflow Transitions
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Current stage:{' '}
              <span className="font-semibold text-slate-800">
                {issue.status_display || formatLabel(ISSUE_STATUSES, issue.status)}
              </span>
            </p>

            <div className="mt-3.5 flex flex-col gap-2">
              {transitions.map((t) => {
                const blockedForDev = Boolean(t.requiresNonDeveloper && isDeveloper);
                return (
                  <button
                    key={t.status}
                    type="button"
                    disabled={saving || blockedForDev}
                    title={
                      blockedForDev
                        ? 'Developers cannot close issues. QA, Managers, or Admins can close.'
                        : `Transition to ${t.label}`
                    }
                    onClick={() => handleStatusTransition(t.status)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      TRANSITION_BUTTON_STYLES[t.tone] || TRANSITION_BUTTON_STYLES.slate
                    }`}
                  >
                    <span>{t.label}</span>
                    <span className="text-[11px] opacity-75">
                      {formatLabel(ISSUE_STATUSES, t.status)}
                    </span>
                  </button>
                );
              })}
            </div>

            {isDeveloper && transitions.some((t) => t.requiresNonDeveloper) && (
              <p className="mt-2.5 text-[11px] text-slate-500">
                Note: Closing a ticket requires QA Tester, Manager, or Admin role.
              </p>
            )}
          </section>

          {/* Ticket Metadata & Assignee Selector */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Ticket Metadata
            </h2>

            {/* Assignee Selector */}
            <div>
              <label
                htmlFor="detail-assignee"
                className="block text-xs font-semibold text-slate-700"
              >
                Assignee
              </label>
              <div className="mt-1.5 flex items-center gap-2.5">
                <UserAvatar user={issue.assignee_detail} size="sm" />
                <select
                  id="detail-assignee"
                  disabled={saving}
                  value={issue.assignee ? String(issue.assignee) : ''}
                  onChange={(e) => handleAssigneeChange(e.target.value)}
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                >
                  <option value="">Unassigned</option>
                  {assignees.map((member) => {
                    const name = getPersonDisplayName(member);
                    return (
                      <option key={member.id} value={member.id}>
                        {name} (@{member.username})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Priority & Severity Selectors */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="detail-priority"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Priority
                </label>
                <select
                  id="detail-priority"
                  disabled={saving}
                  value={issue.priority || 'MEDIUM'}
                  onChange={(e) => handlePriorityChange(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                >
                  {ISSUE_PRIORITIES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="detail-severity"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Severity
                </label>
                <select
                  id="detail-severity"
                  disabled={saving}
                  value={issue.severity || 'MEDIUM'}
                  onChange={(e) => handleSeverityChange(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                >
                  {ISSUE_SEVERITIES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Static Ticket Properties */}
            <dl className="space-y-3 border-t border-slate-100 pt-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Reporter</dt>
                <dd className="font-semibold text-slate-900">
                  <UserAvatar user={issue.reporter_detail} size="xs" showName />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Module</dt>
                <dd className="font-semibold text-slate-900">{issue.module || '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1 text-slate-500">
                  <Globe className="h-3.5 w-3.5" />
                  <span>Environment</span>
                </dt>
                <dd className="font-medium text-slate-800 text-right">
                  {issue.environment || '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1 text-slate-500">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Created</span>
                </dt>
                <dd className="font-medium text-slate-800">{formatDateTime(issue.created_at)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Updated</dt>
                <dd className="font-medium text-slate-800">{formatDateTime(issue.updated_at)}</dd>
              </div>
              {issue.resolved_at && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Resolved</dt>
                  <dd className="font-semibold text-emerald-700">
                    {formatDateTime(issue.resolved_at)}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {/* AI Triage Assistant & Accept AI Recommended Developer */}
          <AiTriagePanel
            isDemoMode={isDemoMode}
            title={issue.title}
            description={issue.description}
            assignees={assignees}
            currentAssigneeId={issue.assignee ? String(issue.assignee) : ''}
            onAcceptDeveloper={handleAcceptAiDeveloper}
            compact
            autoRun
          />
        </aside>
      </div>
    </div>
  );
}
