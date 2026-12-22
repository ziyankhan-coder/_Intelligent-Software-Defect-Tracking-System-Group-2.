import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Sparkles, UserCheck, Wand2 } from 'lucide-react';
import { analyzeBugDraft } from '../api/aiTriage';
import { SeverityBadge } from './Badges';
import UserAvatar, { getPersonDisplayName } from './UserAvatar';

/**
 * AI Triage Assistant & Accept AI Recommended Developer Widget (Milestone 2 - Feature 8)
 * Reusable in both ReportBugPage (creation) and BugDetailPage (triage).
 */
export default function AiTriagePanel({
  isDemoMode = false,
  title = '',
  description = '',
  projectId = null,
  module = '',
  assignees = [],
  currentAssigneeId = '',
  onAcceptDeveloper,
  onApplyClassification = null,
  compact = false,
  autoRun = false,
}) {
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [acceptedJustNow, setAcceptedJustNow] = useState(false);

  const canAnalyze = title.trim().length >= 4 || description.trim().length >= 10;

  const runAnalysis = async () => {
    if (!canAnalyze) return;
    setAnalyzing(true);
    setError('');
    setAcceptedJustNow(false);
    try {
      const analysis = await analyzeBugDraft({
        isDemoMode,
        title: title.trim() || 'Bug analysis draft',
        description: description.trim() || title.trim(),
        projectId,
        module,
        assignees,
      });
      setResult(analysis);
    } catch {
      setError('Unable to run AI triage right now.');
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (!autoRun || !canAnalyze) return undefined;
    let active = true;
    setAnalyzing(true);
    analyzeBugDraft({
      isDemoMode,
      title: title.trim() || 'Bug analysis draft',
      description: description.trim() || title.trim(),
      projectId,
      module,
      assignees,
    })
      .then((analysis) => {
        if (active) setResult(analysis);
      })
      .catch(() => {
        if (active) setError('Unable to run AI triage right now.');
      })
      .finally(() => {
        if (active) setAnalyzing(false);
      });

    return () => {
      active = false;
    };
  }, [autoRun, canAnalyze, isDemoMode, title, description, projectId, module, assignees]);

  const recommendedDev = result?.recommendation?.developer;
  const isAlreadyAssigned =
    recommendedDev && String(currentAssigneeId || '') === String(recommendedDev.id);

  const handleAccept = async () => {
    if (!recommendedDev || !onAcceptDeveloper) return;
    const accepted = await onAcceptDeveloper(recommendedDev, result);
    setAcceptedJustNow(accepted !== false);
  };

  return (
    <div
      className={`rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-blue-50/70 ${
        compact ? 'p-4' : 'p-5'
      } shadow-sm`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">AI Triage Assistant</h3>
            <p className="text-[11px] text-slate-500">
              {result?.source === 'live-api'
                ? 'Project history and developer workload'
                : 'NLP category, severity & developer suggestion'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={!canAnalyze || analyzing}
          onClick={runAnalysis}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {analyzing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Wand2 className="h-3.5 w-3.5" />
          )}
          <span>{analyzing ? 'Analyzing...' : result ? 'Re-analyze' : 'Analyze Draft'}</span>
        </button>
      </div>

      {!canAnalyze && !result && (
        <p className="mt-3 text-xs text-slate-600">
          Enter a bug title or description, then click <span className="font-semibold">Analyze Draft</span> for AI module, severity, and developer recommendations.
        </p>
      )}

      {error && (
        <p className="mt-3 text-xs font-medium text-red-600">{error}</p>
      )}

      {result && (
        <div className="mt-4 space-y-3">
          {/* Predictions Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-100 bg-white px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="text-slate-500 font-medium">Predicted Module:</span>
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700">
                {result.category}
              </span>
              <span className="text-slate-500 font-medium ml-1">Severity:</span>
              <SeverityBadge
                severity={result.suggestedSeverity}
                display={result.severityLabel}
              />
            </div>

            {onApplyClassification && (
              <button
                type="button"
                onClick={() => onApplyClassification(result)}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
              >
                Apply Module & Severity
              </button>
            )}
          </div>

          {/* Recommended Developer Card */}
          {recommendedDev ? (
            <div className="flex flex-col gap-3 rounded-lg border border-indigo-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <UserAvatar user={recommendedDev} size="md" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-bold text-slate-900">
                      {getPersonDisplayName(recommendedDev)}
                    </p>
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {result.recommendation.confidence != null
                        ? `${result.recommendation.confidence}% demo match`
                        : `Score ${result.recommendation.score}`}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    @{recommendedDev.username}
                    {recommendedDev.department ? ` • ${recommendedDev.department}` : ''}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {result.recommendation.reason}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isAlreadyAssigned}
                onClick={handleAccept}
                className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold shadow-sm transition-colors ${
                  isAlreadyAssigned
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 cursor-default'
                    : 'bg-indigo-600 text-white hover:bg-indigo-700'
                }`}
              >
                {isAlreadyAssigned || acceptedJustNow ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Recommended Developer Assigned</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Accept AI Recommended Developer</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Select a project with team members to generate a developer recommendation.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
