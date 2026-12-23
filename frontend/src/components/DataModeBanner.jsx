import { AlertTriangle } from 'lucide-react';

export default function DataModeBanner({ visible, className = 'mb-5' }) {
  if (!visible) return null;

  return (
    <div
      role="status"
      className={`${className} flex items-start sm:items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900`.trim()}
    >
      <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5 sm:mt-0" />
      <div>
        <span className="font-semibold">Temporary Mock Data Active:</span>{' '}
        Backend API is currently unavailable or you are in offline demo mode. Displaying Milestone 3 offline mock data (not connected to a live server).
      </div>
    </div>
  );
}
