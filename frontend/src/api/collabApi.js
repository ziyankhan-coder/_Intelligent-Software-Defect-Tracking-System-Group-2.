/**
 * Real backend calls for Milestone 2-3 collaboration features (Nandhini).
 *
 * Drop-in replacement for the localStorage fallback in collaboration.js: comments, attachments,
 * activity history, merge, notifications, releases, and CSV / PDF downloads.
 * Every path here is checked against the Django URL table by
 * backend/apps/analytics/tests/test_m3_contract.py, so a typo fails CI instead of the demo.
 *
 * Paging: list endpoints return { count, next, previous, results } (page_size, max 100).
 */
import api from './axios';

const unwrap = (promise) => promise.then((response) => response.data);

// ---------------------------------------------------------------- comments
export const listComments = (issueId, params = {}) => unwrap(api.get(`/bugs/${issueId}/comments/`, { params }));
export const addComment = (issueId, body, parent = null) =>
  unwrap(api.post(`/bugs/${issueId}/comments/`, parent ? { body, parent } : { body }));
export const editComment = (issueId, commentId, body) =>
  unwrap(api.patch(`/bugs/${issueId}/comments/${commentId}/`, { body }));
export const deleteComment = (issueId, commentId) => unwrap(api.delete(`/bugs/${issueId}/comments/${commentId}/`));

// ------------------------------------------------------------- attachments
export const listAttachments = (issueId) => unwrap(api.get(`/bugs/${issueId}/attachments/`));

/** file: a File from <input type="file">. Server limit 10 MB; png jpg jpeg gif webp txt log pdf json csv md. */
export const uploadAttachment = (issueId, file, onProgress) => {
  const form = new FormData();
  form.append('file', file);
  return unwrap(api.post(`/bugs/${issueId}/attachments/`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
    onUploadProgress: onProgress && ((event) => onProgress(Math.round((100 * event.loaded) / (event.total || 1)))),
  }));
};
export const deleteAttachment = (issueId, attachmentId) => unwrap(api.delete(`/bugs/${issueId}/attachments/${attachmentId}/`));
export const downloadAttachment = (issueId, attachmentId) =>
  api.get(`/bugs/${issueId}/attachments/${attachmentId}/download/`, { responseType: 'blob', timeout: 60000 });

// ------------------------------------------------------- history and merge
/** Audit trail: [{ actor_name, action, field, old_value, new_value, created_at }] newest first. */
export const getHistory = (issueId, params = {}) => unwrap(api.get(`/bugs/${issueId}/history/`, { params }));
/** This issue is the MASTER; the listed ids become its duplicates. */
export const mergeDuplicatesInto = (masterId, duplicateIds) =>
  unwrap(api.post(`/bugs/${masterId}/merge/`, { duplicate_ids: duplicateIds }));
/** This issue is the DUPLICATE of masterId. */
export const markAsDuplicateOf = (issueId, masterId) => unwrap(api.post(`/bugs/${issueId}/merge/`, { master_id: masterId }));

// ----------------------------------------------------------- notifications
export const listNotifications = (params = {}) => unwrap(api.get('/notifications/', { params })); // response also has unread_count
export const getUnreadCount = () => unwrap(api.get('/notifications/unread-count/')).then((data) => data.unread_count);
export const markNotificationRead = (id) => unwrap(api.patch(`/notifications/${id}/mark-read/`));
export const markAllNotificationsRead = () => unwrap(api.patch('/notifications/mark-read/'));

// ----------------------------------------------------------------- releases
export const listReleases = (params = {}) => unwrap(api.get('/releases/', { params }));
export const createRelease = (payload) => unwrap(api.post('/releases/', payload)); // { project, version: 'v1.0', name }
export const getRelease = (id) => unwrap(api.get(`/releases/${id}/`));
export const publishRelease = (id) => unwrap(api.patch(`/releases/${id}/`, { status: 'RELEASED' }));
export const tagIssues = (releaseId, issueIds) => unwrap(api.post(`/releases/${releaseId}/issues/`, { issue_ids: issueIds }));
export const untagIssue = (releaseId, issueId) => unwrap(api.delete(`/releases/${releaseId}/issues/${issueId}/`));
export const getReleaseReadiness = (id) => unwrap(api.get(`/releases/${id}/readiness/`));

// ------------------------------------------------------- exports (downloads)
/** Same filters as the issue list: project, status, severity, priority, assignee, created_after ... */
export const exportIssuesCsv = (params = {}) =>
  api.get('/analytics/export/csv/', { params, responseType: 'blob', timeout: 60000 });
export const exportSummaryCsv = (params = {}) =>
  api.get('/analytics/export/csv/', { params: { ...params, report: 'summary' }, responseType: 'blob', timeout: 60000 });
export const downloadQualityReportPdf = (params = {}) =>
  api.get('/analytics/report/pdf/', { params, responseType: 'blob', timeout: 60000 });

/** Save a blob response as a file (works in Chrome, Edge and Firefox). */
export function saveBlobResponse(response, fallbackName = 'download') {
  const disposition = response.headers['content-disposition'] || '';
  const match = /filename="?([^";]+)"?/.exec(disposition);
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = match ? match[1] : fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
