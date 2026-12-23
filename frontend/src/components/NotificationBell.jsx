import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  Bug,
  CheckCheck,
  GitPullRequest,
  Layers,
  Loader2,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Webhook,
} from 'lucide-react';
import { extractApiError } from '../api/axios';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notifications';
import { useAuth } from '../context/AuthContext';

const TYPE_ICON_MAP = {
  GITHUB_WEBHOOK: { icon: Webhook, style: 'bg-rose-50 text-rose-600' },
  GITHUB_PR: { icon: GitPullRequest, style: 'bg-purple-50 text-purple-600' },
  SPRINT: { icon: Layers, style: 'bg-indigo-50 text-indigo-600' },
  BUG_ASSIGNED: { icon: Bug, style: 'bg-blue-50 text-blue-600' },
  COMMENT: { icon: MessageSquare, style: 'bg-emerald-50 text-emerald-600' },
  AI_TRIAGE: { icon: Sparkles, style: 'bg-amber-50 text-amber-600' },
};

function formatNotificationTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (Number.isNaN(diffSec)) return '';
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export default function NotificationBell() {
  const { isDemoMode } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState('');

  const wrapperRef = useRef(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getNotifications({ isDemoMode });
      setNotifications(res.data || []);
    } catch (err) {
      const parsed = extractApiError(err, 'Unable to load notifications.');
      setError(parsed.message);
    } finally {
      setLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    setError('');
    try {
      await markAllNotificationsRead({ isDemoMode });
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to mark notifications as read.');
      setError(parsed.message);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleSelectNotification = async (item) => {
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      try {
        await markNotificationRead({ isDemoMode, notificationId: item.id });
      } catch {
        // Optimistic update retained when offline
      }
    }
    setOpen(false);
    if (item.targetUrl) {
      navigate(item.targetUrl);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications (no unread)'
        }
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96"
        >
          {/* Dropdown Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                  {unreadCount} unread
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0 || markingAll}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-blue-600 transition-colors hover:bg-blue-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent"
            >
              {markingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Mark all as read</span>
            </button>
          </div>

          {/* Body */}
          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <div className="space-y-3 p-4" role="status" aria-busy="true">
                {[1, 2, 3].map((item) => (
                  <div key={item} className="h-14 animate-pulse rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : error ? (
              <div
                role="alert"
                className="flex flex-col items-center gap-2 px-4 py-6 text-center text-xs text-red-700"
              >
                <AlertCircle className="h-5 w-5 text-red-500" aria-hidden="true" />
                <p>{error}</p>
                <button
                  type="button"
                  onClick={loadNotifications}
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-red-800 hover:bg-red-100"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell className="mx-auto h-6 w-6 text-slate-300" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-slate-700">
                  All caught up
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  No new defect or GitHub notifications.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {notifications.map((item) => {
                  const meta = TYPE_ICON_MAP[item.type] || TYPE_ICON_MAP.BUG_ASSIGNED;
                  const Icon = meta.icon;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectNotification(item)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                          item.isRead ? 'bg-white' : 'bg-blue-50/40'
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.style}`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={`text-xs leading-snug ${
                                item.isRead
                                  ? 'font-medium text-slate-800'
                                  : 'font-semibold text-slate-900'
                              }`}
                            >
                              {item.title}
                            </p>
                            {!item.isRead && (
                              <span
                                aria-label="Unread"
                                className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600"
                              />
                            )}
                          </div>
                          {item.message && (
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                              {item.message}
                            </p>
                          )}
                          <p className="mt-1 text-[10px] font-medium text-slate-400">
                            {formatNotificationTime(item.createdAt)}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
