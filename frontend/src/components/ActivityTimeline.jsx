import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowRightLeft,
  Clock,
  Flag,
  MessageSquare,
  Paperclip,
  PlusCircle,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import UserAvatar, { getPersonDisplayName } from './UserAvatar';

const EVENT_CONFIG = {
  CREATED: { icon: PlusCircle, bg: 'bg-blue-100 text-blue-700' },
  STATUS_CHANGED: { icon: ArrowRightLeft, bg: 'bg-amber-100 text-amber-700' },
  ASSIGNED: { icon: UserCheck, bg: 'bg-indigo-100 text-indigo-700' },
  PRIORITY_CHANGED: { icon: Flag, bg: 'bg-orange-100 text-orange-700' },
  SEVERITY_CHANGED: { icon: Flag, bg: 'bg-red-100 text-red-700' },
  COMMENT_ADDED: { icon: MessageSquare, bg: 'bg-sky-100 text-sky-700' },
  ATTACHMENT_ADDED: { icon: Paperclip, bg: 'bg-teal-100 text-teal-700' },
  DUPLICATE_MARKED: { icon: AlertTriangle, bg: 'bg-rose-100 text-rose-700' },
  DUPLICATE_UNMARKED: { icon: AlertTriangle, bg: 'bg-slate-100 text-slate-700' },
  AI_TRIAGE_APPLIED: { icon: Sparkles, bg: 'bg-purple-100 text-purple-700' },
};

function formatTimestamp(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Chronological Activity Timeline (Milestone 2 - Feature 4)
 */
export default function ActivityTimeline({ events = [] }) {
  const [newestFirst, setNewestFirst] = useState(false);

  const sortedEvents = useMemo(() => {
    const copy = [...events];
    copy.sort((a, b) => {
      const ta = new Date(a.createdAt || 0).getTime();
      const tb = new Date(b.createdAt || 0).getTime();
      return newestFirst ? tb - ta : ta - tb;
    });
    return copy;
  }, [events, newestFirst]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900">
            Activity Timeline ({events.length})
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setNewestFirst((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <ArrowDownUp className="h-3.5 w-3.5" />
          <span>{newestFirst ? 'Newest First' : 'Oldest First (Chronological)'}</span>
        </button>
      </div>

      {sortedEvents.length === 0 ? (
        <p className="mt-4 text-xs text-slate-500">No activity recorded yet.</p>
      ) : (
        <ol className="mt-5 relative space-y-5 before:absolute before:left-4 before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
          {sortedEvents.map((event) => {
            const cfg = EVENT_CONFIG[event.type] || EVENT_CONFIG.CREATED;
            const Icon = cfg.icon;
            return (
              <li key={event.id} className="relative flex items-start gap-3.5 pl-1">
                <div
                  className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${cfg.bg}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>

                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-700">
                      <UserAvatar user={event.actor} size="xs" />
                      <span className="font-semibold text-slate-900">
                        {getPersonDisplayName(event.actor)}
                      </span>
                      <span>{event.summary}</span>
                    </div>
                    <time className="text-[11px] text-slate-400">
                      {formatTimestamp(event.createdAt)}
                    </time>
                  </div>
                  {event.detail && (
                    <p className="mt-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 border border-slate-100">
                      {event.detail}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
