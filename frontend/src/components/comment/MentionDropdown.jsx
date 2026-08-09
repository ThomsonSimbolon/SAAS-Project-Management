import { Avatar } from '../ui/Avatar';

/**
 * Member picker shown while composing a comment mention (PRD-Fitur-03 §4.1
 * step 2): lists only this task's project members, never the whole org.
 * `onMouseDown` on the list is `preventDefault`-ed so clicking an option
 * never blurs the textarea first (which would lose the caret position we
 * need to splice the mention token in).
 */
export default function MentionDropdown({ members, highlightIndex, onSelect, onHover }) {
  return (
    <div className="w-full overflow-hidden rounded-md border border-border bg-surface shadow-lg" onMouseDown={(event) => event.preventDefault()}>
      <ul className="max-h-48 overflow-y-auto py-1">
        {members.map((member, index) => {
          const id = typeof member === 'string' ? member : member._id;
          const label = typeof member === 'string' ? member : member.name || member.email || member._id;
          const sub = typeof member === 'object' ? member.email : null;
          return (
            <li key={id}>
              <button
                type="button"
                onMouseEnter={() => onHover(index)}
                onClick={() => onSelect(member)}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm ${
                  index === highlightIndex ? 'bg-accent/10 text-accent' : 'text-text hover:bg-bg-subtle'
                }`}
              >
                <Avatar user={member} size="xs" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {sub && sub !== label && <span className="shrink-0 truncate text-xs text-text-muted">{sub}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
