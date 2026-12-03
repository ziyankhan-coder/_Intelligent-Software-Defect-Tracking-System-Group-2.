import { MOCK_USERS } from '../mocks/mockData';

/**
 * Milestone 2 Collaboration Store (Local Persistent Fallback)
 * Used because backend endpoints for comments, attachments, and activity history
 * are scheduled for backend implementation in a subsequent sprint.
 */
const STORAGE_KEY = 'bugflow_m2_collaboration_v1';

function readStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function makeSeededBucket(issue) {
  const createdTime = issue?.created_at ? new Date(issue.created_at).getTime() : Date.now() - 86400000 * 3;
  const iso = (offsetMs) => new Date(createdTime + offsetMs).toISOString();

  const reporter = issue?.reporter_detail || MOCK_USERS[4];
  const assignee = issue?.assignee_detail || MOCK_USERS[2];
  const reviewer = MOCK_USERS[1];

  const comments = [
    {
      id: `c-${issue?.id || 0}-1`,
      parentId: null,
      author: reporter,
      body: `Reproduced this on the latest staging build (${issue?.environment || 'Chrome / Windows 11'}). Let me know if additional stack traces are needed.`,
      createdAt: iso(1000 * 60 * 45),
    },
    {
      id: `c-${issue?.id || 0}-2`,
      parentId: `c-${issue?.id || 0}-1`,
      author: assignee,
      body: 'Thanks! Looking into the root cause now — appears related to request payload handling.',
      createdAt: iso(1000 * 60 * 110),
    },
  ];

  const sampleLogContent = [
    `[${iso(1000 * 60 * 10)}] ERROR bugflow.handlers: Unhandled exception on ${issue?.module || 'Core'} workflow`,
    `Ticket: ${issue?.project_key || 'BF'}-${issue?.id || '?'} | Severity: ${issue?.severity || 'MEDIUM'}`,
    `Traceback (most recent call last):`,
    `  File "/app/bugflow/views.py", line 142, in dispatch_request`,
    `    result = validator.validate_payload(request.data)`,
    `ValueError: Unexpected input state encountered during processing`,
  ].join('\n');

  const attachments = [
    {
      id: `att-${issue?.id || 0}-1`,
      kind: 'log',
      name: `${(issue?.project_key || 'bf').toLowerCase()}-${issue?.id || 'issue'}-stacktrace.log`,
      size: sampleLogContent.length,
      mimeType: 'text/plain',
      content: sampleLogContent,
      uploadedBy: reporter,
      createdAt: iso(1000 * 60 * 40),
    },
  ];

  const activity = [
    {
      id: `act-${issue?.id || 0}-1`,
      type: 'CREATED',
      actor: reporter,
      summary: `reported issue ${issue?.project_key ? `${issue.project_key}-${issue.id}` : `#${issue?.id}`}`,
      detail: `Initial severity set to ${issue?.severity_display || issue?.severity || 'Medium'}`,
      createdAt: iso(0),
    },
  ];

  if (issue?.assignee_detail) {
    activity.push({
      id: `act-${issue?.id || 0}-2`,
      type: 'ASSIGNED',
      actor: reviewer,
      summary: `assigned ticket to ${assignee.first_name || assignee.username}`,
      detail: `Owner: @${assignee.username}`,
      createdAt: iso(1000 * 60 * 30),
    });
  }

  if (issue?.status && issue.status !== 'OPEN') {
    activity.push({
      id: `act-${issue?.id || 0}-3`,
      type: 'STATUS_CHANGED',
      actor: assignee,
      summary: `transitioned status to ${issue.status_display || issue.status}`,
      detail: `Open → ${issue.status_display || issue.status}`,
      createdAt: iso(1000 * 60 * 150),
    });
  }

  return { comments, attachments, activity };
}

function ensureIssueBucket(issue) {
  if (!issue?.id) {
    return { comments: [], attachments: [], activity: [] };
  }
  const key = String(issue.id);
  const store = readStore();
  if (!store[key]) {
    store[key] = makeSeededBucket(issue);
    writeStore(store);
  }
  return store[key];
}

export function getIssueCollaborationData(issue) {
  return ensureIssueBucket(issue);
}

export function addIssueComment(issue, { body, parentId = null, author }) {
  const key = String(issue.id);
  const store = readStore();
  const bucket = store[key] || makeSeededBucket(issue);
  const now = new Date().toISOString();

  const newComment = {
    id: `c-${key}-${Date.now()}`,
    parentId,
    author,
    body: body.trim(),
    createdAt: now,
  };

  bucket.comments = [...bucket.comments, newComment];
  bucket.activity = [
    ...bucket.activity,
    {
      id: `act-${key}-${Date.now()}`,
      type: 'COMMENT_ADDED',
      actor: author,
      summary: parentId ? 'replied to a comment thread' : 'added a comment',
      detail: body.trim().slice(0, 90) + (body.trim().length > 90 ? '…' : ''),
      createdAt: now,
    },
  ];

  store[key] = bucket;
  writeStore(store);
  return bucket;
}

export function deleteIssueComment(issueId, commentId) {
  const key = String(issueId);
  const store = readStore();
  const bucket = store[key];
  if (!bucket) return null;

  // Remove target comment and any direct/nested replies
  const removeIds = new Set([commentId]);
  let changed = true;
  while (changed) {
    changed = false;
    bucket.comments.forEach((c) => {
      if (c.parentId && removeIds.has(c.parentId) && !removeIds.has(c.id)) {
        removeIds.add(c.id);
        changed = true;
      }
    });
  }

  bucket.comments = bucket.comments.filter((c) => !removeIds.has(c.id));
  store[key] = bucket;
  writeStore(store);
  return bucket;
}

export function addIssueAttachment(issue, attachment, actor) {
  const key = String(issue.id);
  const store = readStore();
  const bucket = store[key] || makeSeededBucket(issue);
  const now = new Date().toISOString();

  const item = {
    id: `att-${key}-${Date.now()}`,
    ...attachment,
    uploadedBy: actor,
    createdAt: now,
  };

  bucket.attachments = [item, ...bucket.attachments];
  bucket.activity = [
    ...bucket.activity,
    {
      id: `act-${key}-${Date.now()}`,
      type: 'ATTACHMENT_ADDED',
      actor,
      summary: `uploaded ${attachment.kind === 'image' ? 'screenshot' : 'error log'} "${attachment.name}"`,
      detail: `${Math.max(1, Math.round((attachment.size || 0) / 1024))} KB`,
      createdAt: now,
    },
  ];

  store[key] = bucket;
  writeStore(store);
  return bucket;
}

export function deleteIssueAttachment(issueId, attachmentId) {
  const key = String(issueId);
  const store = readStore();
  const bucket = store[key];
  if (!bucket) return null;

  bucket.attachments = bucket.attachments.filter((a) => a.id !== attachmentId);
  store[key] = bucket;
  writeStore(store);
  return bucket;
}

export function appendIssueActivity(issue, { type, actor, summary, detail = '' }) {
  if (!issue?.id) return null;
  const key = String(issue.id);
  const store = readStore();
  const bucket = store[key] || makeSeededBucket(issue);
  const now = new Date().toISOString();

  bucket.activity = [
    ...bucket.activity,
    {
      id: `act-${key}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type,
      actor,
      summary,
      detail,
      createdAt: now,
    },
  ];

  store[key] = bucket;
  writeStore(store);
  return bucket;
}
