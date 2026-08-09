import { parseCommentSegments } from '../../lib/mention';

/**
 * Renders stored comment content, turning `@[userId:DisplayName]` tokens
 * into readable mention chips instead of the raw token (PRD-Fitur-03 §6.1).
 * `resolveName(userId)` lets the caller prefer a mentioned user's *current*
 * display name (still a project member) over the token's point-in-time
 * snapshot name, falling back to that snapshot when it returns nothing
 * (§7.2: a removed member's old mention still renders, just unresolvable).
 */
export default function CommentContent({ content, resolveName }) {
  const segments = parseCommentSegments(content);

  return (
    <p className="whitespace-pre-wrap break-words text-sm text-text">
      {segments.map((segment, index) =>
        segment.type === 'mention' ? (
          <span key={`mention-${segment.userId}-${index}`} className="rounded bg-accent/10 px-1 py-0.5 font-medium text-accent">
            @{resolveName?.(segment.userId) || segment.displayName}
          </span>
        ) : (
          <span key={`text-${index}`}>{segment.value}</span>
        )
      )}
    </p>
  );
}
