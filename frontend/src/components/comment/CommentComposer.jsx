import { useEffect, useRef, useState } from 'react';
import Button from '../ui/Button';
import Textarea from '../ui/Textarea';
import MentionDropdown from './MentionDropdown';
import { buildMentionToken, detectMentionTrigger } from '../../lib/mention';

const MAX_LENGTH = 5000; // PRD-Fitur-03 §3/§7.6
const COUNTER_THRESHOLD = MAX_LENGTH - 200; // only show the counter once it's getting close

function memberId(member) {
  return typeof member === 'string' ? member : member._id;
}

function memberLabel(member) {
  if (typeof member === 'string') return member;
  return member.name || member.email || member._id;
}

/**
 * Shared comment composer for both "new comment" (PRD §4.1) and "edit
 * comment" (§4.2) — same textarea + mention behavior either way. Typing "@"
 * opens a dropdown of this task's project members (not the whole org);
 * picking one inserts the `@[userId:DisplayName]` token (§6.1) at the caret
 * rather than raw display text. Enter submits, Shift+Enter inserts a
 * newline (both are suspended while the mention dropdown is open, where
 * Enter instead confirms the highlighted option).
 */
export default function CommentComposer({
  projectMembers = [],
  initialValue = '',
  placeholder = 'Tulis komentar... ketik @ untuk mention',
  submitLabel = 'Kirim',
  isSubmitting = false,
  autoFocus = false,
  onSubmit,
  onCancel,
}) {
  const [value, setValue] = useState(initialValue);
  const [trigger, setTrigger] = useState(null); // { at, query } | null
  const [highlightIndex, setHighlightIndex] = useState(0);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
  }, [autoFocus]);

  const candidateMembers = projectMembers.filter((member) => memberId(member));
  const filteredMembers = trigger
    ? candidateMembers.filter((member) => memberLabel(member).toLowerCase().includes(trigger.query.toLowerCase())).slice(0, 6)
    : [];
  const isDropdownOpen = Boolean(trigger) && filteredMembers.length > 0;

  useEffect(() => {
    setHighlightIndex(0);
  }, [trigger?.query]);

  function recomputeTrigger(el) {
    if (!el) return;
    setTrigger(detectMentionTrigger(el.value, el.selectionStart ?? el.value.length));
  }

  function handleChange(event) {
    setValue(event.target.value);
    recomputeTrigger(event.target);
  }

  function insertMention(member) {
    if (!trigger) return;
    const id = memberId(member);
    const name = memberLabel(member);
    const token = buildMentionToken(id, name);
    const caret = textareaRef.current?.selectionStart ?? value.length;
    const before = value.slice(0, trigger.at);
    const after = value.slice(caret);
    const nextValue = `${before}${token} ${after}`;
    setValue(nextValue);
    setTrigger(null);
    requestAnimationFrame(() => {
      const pos = before.length + token.length + 1;
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(pos, pos);
    });
  }

  const trimmed = value.trim();
  const canSubmit = trimmed.length > 0 && trimmed.length <= MAX_LENGTH && !isSubmitting;

  async function handleSubmit() {
    if (!canSubmit) return;
    try {
      await onSubmit(trimmed);
      setValue('');
      setTrigger(null);
    } catch {
      // Parent already surfaced a toast on failure — keep the draft so the user doesn't lose it.
    }
  }

  function handleKeyDown(event) {
    if (isDropdownOpen) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setHighlightIndex((prev) => (prev + 1) % filteredMembers.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setHighlightIndex((prev) => (prev - 1 + filteredMembers.length) % filteredMembers.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        insertMention(filteredMembers[highlightIndex]);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setTrigger(null);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Textarea
          ref={textareaRef}
          rows={3}
          value={value}
          placeholder={placeholder}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onKeyUp={(event) => recomputeTrigger(event.target)}
          onClick={(event) => recomputeTrigger(event.target)}
          onBlur={() => setTimeout(() => setTrigger(null), 100)}
        />
        {isDropdownOpen && (
          <div className="absolute left-0 right-0 top-full z-20 mt-1">
            <MentionDropdown members={filteredMembers} highlightIndex={highlightIndex} onSelect={insertMention} onHover={setHighlightIndex} />
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs ${value.length > MAX_LENGTH ? 'text-status-danger' : 'text-text-muted'}`}>
          {value.length > COUNTER_THRESHOLD ? `${value.length}/${MAX_LENGTH}` : ''}
        </span>
        <div className="flex gap-2">
          {onCancel && (
            <Button type="button" variant="secondary" className="w-auto" onClick={onCancel} disabled={isSubmitting}>
              Batal
            </Button>
          )}
          <Button type="button" className="w-auto" onClick={handleSubmit} isLoading={isSubmitting} disabled={!canSubmit}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
