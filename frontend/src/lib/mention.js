/**
 * Mention token parsing/encoding shared by the comment composer and renderer
 * (docs/PRD-Fitur-03-Comment-Collaboration.md §6.1): comments are stored with
 * an inline token `@[userId:DisplayName]` instead of raw display text, so a
 * later user rename doesn't corrupt old comment history and two members with
 * the same display name aren't ambiguous. `DisplayName` inside the token is
 * only a point-in-time snapshot — render code should prefer the mentioned
 * user's *current* name when it's still resolvable (still a project member)
 * and fall back to the token's snapshot name otherwise (PRD §7.2: a removed
 * member's old mention stays in history, unresolvable but not broken).
 */

// 24 hex-char Mongo ObjectId, display name is anything up to the closing `]`.
const MENTION_REGEX = /@\[([a-f0-9]{24}):([^\]]+)\]/g;

/** Builds the exact token to splice into comment content when a mention is picked. */
export function buildMentionToken(userId, displayName) {
  return `@[${userId}:${displayName}]`;
}

/** All mentioned userIds in `content`, de-duplicated, in first-seen order (PRD §6.2 dedup applies server-side per comment; this just extracts candidates). */
export function extractMentionedUserIds(content) {
  if (!content) return [];
  const ids = [];
  const seen = new Set();
  for (const match of content.matchAll(MENTION_REGEX)) {
    const id = match[1];
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

/**
 * Splits `content` into an ordered list of
 * `{ type: 'text', value }` | `{ type: 'mention', userId, displayName }`
 * segments, for rendering mention tokens as readable chips instead of the
 * raw `@[id:Name]` text (PRD §6.1).
 */
export function parseCommentSegments(content) {
  if (!content) return [];
  const segments = [];
  let lastIndex = 0;
  for (const match of content.matchAll(MENTION_REGEX)) {
    const [full, userId, displayName] = match;
    const index = match.index ?? 0;
    if (index > lastIndex) segments.push({ type: 'text', value: content.slice(lastIndex, index) });
    segments.push({ type: 'mention', userId, displayName });
    lastIndex = index + full.length;
  }
  if (lastIndex < content.length) segments.push({ type: 'text', value: content.slice(lastIndex) });
  return segments;
}

/**
 * Detects an in-progress "@query" mention trigger ending exactly at `caret`
 * in `text`: the `@` must be at the very start of the text or right after
 * whitespace, and nothing but non-whitespace characters may follow it up to
 * the caret. Returns `{ at, query }` (`at` = index of the `@` character) or
 * `null`. Used by the comment composer (PRD §4.1 step 2) to decide whether
 * to show the mention dropdown and what to filter it by.
 */
export function detectMentionTrigger(text, caret) {
  const before = text.slice(0, caret);
  const at = before.lastIndexOf('@');
  if (at === -1) return null;
  const charBeforeAt = at > 0 ? before[at - 1] : '';
  if (charBeforeAt && !/\s/.test(charBeforeAt)) return null;
  const query = before.slice(at + 1);
  if (/\s/.test(query)) return null;
  return { at, query };
}
