import { useMemo, useState } from 'react';
import { CornerDownRight, MessageSquare, Send, Trash2 } from 'lucide-react';
import { RoleBadge } from './Badges';
import UserAvatar, { getPersonDisplayName } from './UserAvatar';

function formatRelativeOrDate(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function CommentNode({
  comment,
  repliesByParent,
  depth = 0,
  currentUser,
  replyingToId,
  setReplyingToId,
  replyText,
  setReplyText,
  onSubmitReply,
  onDelete,
}) {
  const children = repliesByParent.get(comment.id) || [];
  const isOwner = currentUser && comment.author?.id === currentUser.id;
  const isReplying = replyingToId === comment.id;

  return (
    <div className={depth > 0 ? 'mt-3 pl-4 border-l-2 border-slate-200' : ''}>
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserAvatar user={comment.author} size="sm" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-900">
                  {getPersonDisplayName(comment.author)}
                </span>
                <RoleBadge
                  role={comment.author?.role}
                  display={comment.author?.role_display}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                {formatRelativeOrDate(comment.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {depth < 3 && (
              <button
                type="button"
                onClick={() => {
                  setReplyingToId(isReplying ? null : comment.id);
                  setReplyText('');
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-blue-600"
              >
                <CornerDownRight className="h-3.5 w-3.5" />
                <span>Reply</span>
              </button>
            )}
            {isOwner && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(comment.id)}
                title="Delete comment"
                className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {comment.body}
        </p>

        {isReplying && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSubmitReply(comment.id);
            }}
            className="mt-3 flex flex-col gap-2 rounded-lg border border-blue-100 bg-blue-50/40 p-2.5"
          >
            <textarea
              rows={2}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to ${getPersonDisplayName(comment.author)}...`}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReplyingToId(null);
                  setReplyText('');
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!replyText.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-3 w-3" />
                <span>Post Reply</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {children.map((child) => (
        <CommentNode
          key={child.id}
          comment={child}
          repliesByParent={repliesByParent}
          depth={depth + 1}
          currentUser={currentUser}
          replyingToId={replyingToId}
          setReplyingToId={setReplyingToId}
          replyText={replyText}
          setReplyText={setReplyText}
          onSubmitReply={onSubmitReply}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}

/**
 * Threaded Comments Panel (Milestone 2 - Feature 2)
 */
export default function CommentsPanel({
  comments = [],
  currentUser,
  onAddComment,
  onDeleteComment,
}) {
  const [newComment, setNewComment] = useState('');
  const [replyingToId, setReplyingToId] = useState(null);
  const [replyText, setReplyText] = useState('');

  const { topLevel, repliesByParent } = useMemo(() => {
    const map = new Map();
    const roots = [];
    comments.forEach((c) => {
      if (!c.parentId) {
        roots.push(c);
      } else {
        const arr = map.get(c.parentId) || [];
        arr.push(c);
        map.set(c.parentId, arr);
      }
    });
    return { topLevel: roots, repliesByParent: map };
  }, [comments]);

  const handlePostComment = (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    onAddComment({ body: newComment.trim(), parentId: null });
    setNewComment('');
  };

  const handleSubmitReply = (parentId) => {
    if (!replyText.trim()) return;
    onAddComment({ body: replyText.trim(), parentId });
    setReplyingToId(null);
    setReplyText('');
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900">
            Threaded Comments ({comments.length})
          </h2>
        </div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
          Mock Store (API Pending)
        </span>
      </div>

      {/* New Top-Level Comment Form */}
      <form onSubmit={handlePostComment} className="mt-4 space-y-2.5">
        <div className="flex items-start gap-3">
          <UserAvatar user={currentUser} size="sm" />
          <div className="flex-1">
            <textarea
              rows={3}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Share debugging notes, root-cause findings, or verification feedback..."
              aria-label="Add a comment"
              className="block w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!newComment.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Post Comment</span>
          </button>
        </div>
      </form>

      {/* Comment Threads */}
      <div className="mt-6 space-y-4">
        {topLevel.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
            No comments yet. Start the discussion above.
          </div>
        ) : (
          topLevel.map((comment) => (
            <CommentNode
              key={comment.id}
              comment={comment}
              repliesByParent={repliesByParent}
              currentUser={currentUser}
              replyingToId={replyingToId}
              setReplyingToId={setReplyingToId}
              replyText={replyText}
              setReplyText={setReplyText}
              onSubmitReply={handleSubmitReply}
              onDelete={onDeleteComment}
            />
          ))
        )}
      </div>
    </section>
  );
}
