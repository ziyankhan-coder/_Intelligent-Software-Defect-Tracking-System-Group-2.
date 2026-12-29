const AVATAR_COLORS = {
  ADMIN: 'bg-purple-600 text-white',
  MANAGER: 'bg-indigo-600 text-white',
  DEVELOPER: 'bg-blue-600 text-white',
  QA: 'bg-teal-600 text-white',
  USER: 'bg-amber-600 text-white',
};

export function getPersonDisplayName(user) {
  if (!user) return 'Unassigned';
  const full = `${user.first_name || ''} ${user.last_name || ''}`.trim();
  return full || user.username || user.email || 'User';
}

export function getPersonInitials(user) {
  if (!user) return '?';
  const name = getPersonDisplayName(user);
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export default function UserAvatar({ user, size = 'sm', showName = false }) {
  const sizeClasses = {
    xs: 'h-6 w-6 text-[10px]',
    sm: 'h-7 w-7 text-xs',
    md: 'h-9 w-9 text-xs',
    lg: 'h-10 w-10 text-sm',
  }[size] || 'h-7 w-7 text-xs';

  if (!user) {
    return (
      <div className="inline-flex items-center gap-2">
        <span
          title="Unassigned"
          className={`inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 font-semibold text-slate-400 ${sizeClasses}`}
        >
          —
        </span>
        {showName && <span className="text-xs text-slate-500">Unassigned</span>}
      </div>
    );
  }

  const displayName = getPersonDisplayName(user);
  const initials = getPersonInitials(user);
  const colorClass = AVATAR_COLORS[user.role] || 'bg-slate-600 text-white';

  return (
    <div className="inline-flex items-center gap-2 min-w-0">
      <span
        title={`${displayName}${user.role_display ? ` (${user.role_display})` : ''}`}
        className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold shadow-sm ${colorClass} ${sizeClasses}`}
      >
        {initials}
      </span>
      {showName && (
        <span className="truncate text-xs font-medium text-slate-700">{displayName}</span>
      )}
    </div>
  );
}
