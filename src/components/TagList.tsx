import './TagList.css';

interface TagListProps {
  tags: string[];
  activeTag?: string | null;
  // How many tags to show; the rest are counted and listed in the hint.
  limit?: number;
  tabIndex?: number;
  onSelect: (tag: string) => void;
}

export function TagList({ tags, activeTag = null, limit = Infinity, tabIndex, onSelect }: TagListProps) {
  if (tags.length === 0) return <>—</>;

  // The active tag must stay visible: it explains why the row is in the filtered list.
  const ordered = activeTag && tags.includes(activeTag) ? [activeTag, ...tags.filter((t) => t !== activeTag)] : tags;
  const hidden = ordered.slice(limit);

  return (
    <span className="tags">
      {ordered.slice(0, limit).map((tag) => (
        <button
          key={tag}
          type="button"
          tabIndex={tabIndex}
          className={`tag${tag === activeTag ? ' tag--active' : ''}`}
          title={`Show machines tagged ${tag}`}
          onClick={(event) => {
            event.stopPropagation();
            onSelect(tag);
          }}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          {tag}
        </button>
      ))}
      {hidden.length > 0 && (
        <span className="tags__more" title={hidden.join(', ')} aria-label={`and ${hidden.join(', ')}`}>
          +{hidden.length}
        </span>
      )}
    </span>
  );
}
