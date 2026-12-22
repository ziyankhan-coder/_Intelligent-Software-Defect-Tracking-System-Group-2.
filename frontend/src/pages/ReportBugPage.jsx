import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Send } from 'lucide-react';
import { extractApiError } from '../api/axios';
import { createIssue, getAllIssues, getAssignableUsers, getProjects } from '../api/issues';
import AiTriagePanel from '../components/AiTriagePanel';
import DataModeBanner from '../components/DataModeBanner';
import DuplicateWarningBanner from '../components/DuplicateWarningBanner';
import {
  ISSUE_PRIORITIES,
  REPORT_BUG_MODULES,
  REPORT_BUG_SEVERITIES,
} from '../constants/issueOptions';
import { findPotentialDuplicates } from '../constants/workflow';
import { useAuth } from '../context/AuthContext';

function formatUserLabel(user) {
  const full = `${user.first_name || ''} ${user.last_name || ''}`.trim();
  const base = full ? `${full} (@${user.username})` : user.username;
  return user.role_display ? `${base} — ${user.role_display}` : base;
}

export default function ReportBugPage() {
  const { user, isDemoMode } = useAuth();
  const navigate = useNavigate();

  const [projects, setProjects] = useState([]);
  const [assignees, setAssignees] = useState([]);
  const [existingIssues, setExistingIssues] = useState([]);
  const [dismissedDupBanner, setDismissedDupBanner] = useState(false);
  const [isMockData, setIsMockData] = useState(isDemoMode);
  const [loadingOptions, setLoadingOptions] = useState(true);

  const [form, setForm] = useState({
    project: '',
    title: '',
    description: '',
    reproduction_steps: '',
    severity: 'MEDIUM',
    priority: 'MEDIUM',
    module: '',
    assignee: '',
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadProjects() {
      setLoadingOptions(true);
      try {
        const res = await getProjects({ isDemoMode });
        if (!active) return;
        const list = res.data || [];
        setProjects(list);
        setIsMockData(Boolean(res.isMock));
        if (list.length > 0) {
          setForm((prev) => ({ ...prev, project: prev.project || String(list[0].id) }));
        }
      } catch (err) {
        if (active) {
          const parsed = extractApiError(err, 'Unable to load projects.');
          setServerError(parsed.message);
        }
      } finally {
        if (active) setLoadingOptions(false);
      }
    }

    loadProjects();
    return () => {
      active = false;
    };
  }, [isDemoMode]);

  useEffect(() => {
    let active = true;

    async function loadAssignees() {
      try {
        const res = await getAssignableUsers({
          isDemoMode,
          projectId: form.project || undefined,
        });
        if (!active) return;
        setAssignees(res.data || []);
        if (res.isMock) setIsMockData(true);
      } catch {
        if (active) setAssignees([]);
      }
    }

    loadAssignees();
    return () => {
      active = false;
    };
  }, [isDemoMode, form.project]);

  useEffect(() => {
    let active = true;

    async function loadExistingForDuplicateCheck() {
      try {
        const res = await getAllIssues({
          isDemoMode,
          params: form.project ? { project: form.project } : {},
        });
        if (active) {
          setExistingIssues(res.data || []);
        }
      } catch {
        if (active) setExistingIssues([]);
      }
    }

    loadExistingForDuplicateCheck();
    return () => {
      active = false;
    };
  }, [isDemoMode, form.project]);

  const duplicateMatches = useMemo(() => {
    if (dismissedDupBanner) return [];
    if (form.title.trim().length < 5 && form.description.trim().length < 12) return [];
    return findPotentialDuplicates({
      title: form.title,
      description: form.description,
      issues: existingIssues,
      projectId: form.project || null,
      limit: 3,
    });
  }, [form.title, form.description, form.project, existingIssues, dismissedDupBanner]);

  const updateField = (field, value) => {
    if (field === 'title' || field === 'description') {
      setDismissedDupBanner(false);
    }
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const validate = () => {
    const errors = {};

    if (!form.title.trim()) {
      errors.title = 'Bug title is required.';
    } else if (form.title.trim().length < 5) {
      errors.title = 'Title must be at least 5 characters.';
    }

    if (!form.description.trim()) {
      errors.description = 'Description is required.';
    } else if (form.description.trim().length < 10) {
      errors.description = 'Please provide a description of at least 10 characters.';
    }

    if (!form.reproduction_steps.trim()) {
      errors.reproduction_steps = 'Reproduction steps are required.';
    }

    if (!form.severity) {
      errors.severity = 'Please select a severity level.';
    }

    if (!form.module.trim()) {
      errors.module = 'Affected module is required.';
    }

    if (!form.project) {
      errors.project =
        projects.length === 0
          ? 'No projects are assigned to your account. Ask a Manager/Admin to add you to a project first.'
          : 'Please select a project.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    setSuccessMessage('');

    if (!validate()) return;

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      reproduction_steps: form.reproduction_steps.trim(),
      issue_type: 'BUG',
      severity: form.severity,
      priority: form.priority,
      module: form.module.trim(),
      project: form.project ? Number(form.project) : undefined,
      assignee: form.assignee ? Number(form.assignee) : null,
    };

    setSubmitting(true);
    try {
      const res = await createIssue({
        isDemoMode,
        payload,
        currentUser: user,
      });
      setIsMockData(Boolean(res.isMock));
      const createdId = res.data?.id;
      setSuccessMessage(
        `Bug report ${createdId ? `#${createdId} ` : ''}submitted successfully.`
      );
      setTimeout(() => {
        navigate('/issues');
      }, 900);
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to submit bug report.');
      setServerError(parsed.message);
      setFieldErrors((prev) => ({ ...prev, ...parsed.fieldErrors }));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <DataModeBanner visible={isMockData} />

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Report New Bug</h1>
        <p className="mt-1 text-sm text-slate-600">
          Log a detailed defect report with reproduction steps, severity, and assignment.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        {serverError && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
            <span>{serverError}</span>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="mb-6 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMessage} Redirecting to Issues...</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {/* Title */}
          <div>
            <label htmlFor="bug-title" className="block text-sm font-medium text-slate-700">
              Bug Title <span className="text-red-500">*</span>
            </label>
            <input
              id="bug-title"
              type="text"
              value={form.title}
              onChange={(e) => updateField('title', e.target.value)}
              placeholder="e.g., Login returns 500 when password contains a percent sign"
              className={`mt-1.5 block w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.title
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                  : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
              }`}
            />
            {fieldErrors.title && (
              <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.title}</p>
            )}
          </div>

          {/* Duplicate Bug Warning Banner */}
          <DuplicateWarningBanner
            matches={duplicateMatches}
            onDismiss={() => setDismissedDupBanner(true)}
          />

          {/* AI Triage Assistant & Accept AI Recommended Developer */}
          <AiTriagePanel
            key={form.project}
            projectId={form.project}
            module={form.module}
            isDemoMode={isDemoMode}
            title={form.title}
            description={form.description}
            assignees={assignees}
            currentAssigneeId={form.assignee}
            onAcceptDeveloper={(dev) => updateField('assignee', String(dev.id))}
            onApplyClassification={(result) => {
              if (result.suggestedModule) updateField('module', result.suggestedModule);
              if (result.suggestedSeverity) updateField('severity', result.suggestedSeverity);
            }}
          />

          {/* Project & Module */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="bug-project"
                className="block text-sm font-medium text-slate-700"
              >
                Project <span className="text-red-500">*</span>
              </label>
              <select
                id="bug-project"
                value={form.project}
                disabled={loadingOptions}
                onChange={(e) => {
                  updateField('project', e.target.value);
                  updateField('assignee', '');
                }}
                className={`mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                  fieldErrors.project
                    ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                }`}
              >
                {projects.length === 0 ? (
                  <option value="">No projects available</option>
                ) : (
                  projects.map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      {proj.name} ({proj.key})
                    </option>
                  ))
                )}
              </select>
              {fieldErrors.project && (
                <p className="mt-1 text-xs font-medium text-red-600">
                  {fieldErrors.project}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="bug-module" className="block text-sm font-medium text-slate-700">
                Module <span className="text-red-500">*</span>
              </label>
              <select
                id="bug-module"
                value={form.module}
                onChange={(e) => updateField('module', e.target.value)}
                className={`mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                  fieldErrors.module
                    ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                }`}
              >
                <option value="">Select module</option>
                {REPORT_BUG_MODULES.map((mod) => (
                  <option key={mod.value} value={mod.value}>
                    {mod.label}
                  </option>
                ))}
              </select>
              {fieldErrors.module && (
                <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.module}</p>
              )}
            </div>
          </div>

          {/* Severity, Priority & Assignee */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div>
              <label
                htmlFor="bug-severity"
                className="block text-sm font-medium text-slate-700"
              >
                Severity <span className="text-red-500">*</span>
              </label>
              <select
                id="bug-severity"
                value={form.severity}
                onChange={(e) => updateField('severity', e.target.value)}
                className={`mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                  fieldErrors.severity
                    ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                }`}
              >
                {REPORT_BUG_SEVERITIES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              {fieldErrors.severity && (
                <p className="mt-1 text-xs font-medium text-red-600">
                  {fieldErrors.severity}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="bug-priority"
                className="block text-sm font-medium text-slate-700"
              >
                Priority
              </label>
              <select
                id="bug-priority"
                value={form.priority}
                onChange={(e) => updateField('priority', e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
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
                htmlFor="bug-assignee"
                className="block text-sm font-medium text-slate-700"
              >
                Assignee
              </label>
              <select
                id="bug-assignee"
                value={form.assignee}
                onChange={(e) => updateField('assignee', e.target.value)}
                className={`mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                  fieldErrors.assignee
                    ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                }`}
              >
                <option value="">Unassigned</option>
                {assignees.map((member) => (
                  <option key={member.id} value={member.id}>
                    {formatUserLabel(member)}
                  </option>
                ))}
              </select>
              {fieldErrors.assignee && (
                <p className="mt-1 text-xs font-medium text-red-600">
                  {fieldErrors.assignee}
                </p>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="bug-description"
              className="block text-sm font-medium text-slate-700"
            >
              Description <span className="text-red-500">*</span>
            </label>
            <textarea
              id="bug-description"
              rows={4}
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="Describe the observed behavior, expected behavior, and impact..."
              className={`mt-1.5 block w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.description
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                  : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
              }`}
            />
            {fieldErrors.description && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {fieldErrors.description}
              </p>
            )}
          </div>

          {/* Reproduction Steps */}
          <div>
            <label htmlFor="bug-steps" className="block text-sm font-medium text-slate-700">
              Reproduction Steps <span className="text-red-500">*</span>
            </label>
            <textarea
              id="bug-steps"
              rows={4}
              value={form.reproduction_steps}
              onChange={(e) => updateField('reproduction_steps', e.target.value)}
              placeholder={'1. Navigate to /login\n2. Enter test credentials\n3. Click Sign In\n4. Observe HTTP 500 error'}
              className={`mt-1.5 block w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.reproduction_steps
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
                  : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
              }`}
            />
            {fieldErrors.reproduction_steps && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {fieldErrors.reproduction_steps}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => navigate('/issues')}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Bug'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
