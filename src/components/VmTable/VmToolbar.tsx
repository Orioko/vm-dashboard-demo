import type { VmAction } from '../../types';
import { STATE_FILTERS, type StateFilter } from '../../viewState';
import type { TagOption } from './tagOptions';
import { VM_ACTIONS } from './vmActions';

const STATE_FILTER_LABELS: Record<StateFilter, string> = {
  all: 'All states',
  running: 'Powered on',
  stopped: 'Powered off',
  paused: 'Suspended',
  error: 'Error',
  unknown: 'Unknown',
};

interface VmToolbarProps {
  readOnly: boolean;
  isActionAvailable: (action: VmAction) => boolean;
  stateFilter: StateFilter;
  tag: string | null;
  tagOptions: TagOption[];
  query: string;
  onAction: (action: VmAction) => void;
  onStateFilterChange: (stateFilter: StateFilter) => void;
  onTagChange: (tag: string | null) => void;
  onQueryChange: (query: string) => void;
}

export function VmToolbar({
  readOnly,
  isActionAvailable,
  stateFilter,
  tag,
  tagOptions,
  query,
  onAction,
  onStateFilterChange,
  onTagChange,
  onQueryChange,
}: VmToolbarProps) {
  return (
    <div className="toolbar" role="toolbar" aria-label="Virtual machine actions">
      <div className="toolbar__group">
        {readOnly && <span className="toolbar__note">Read-only access</span>}
        {!readOnly &&
          VM_ACTIONS.map(({ action, label, icon }) => (
            <button
              key={action}
              type="button"
              className="tool-button"
              disabled={!isActionAvailable(action)}
              onClick={() => onAction(action)}
            >
              {icon}
              {label}
            </button>
          ))}
      </div>
      <div className="toolbar__group toolbar__group--filters">
        <select
          className="field"
          aria-label="Filter by state"
          value={stateFilter}
          onChange={(event) => onStateFilterChange(event.target.value as StateFilter)}
        >
          {STATE_FILTERS.map((value) => (
            <option key={value} value={value}>
              {STATE_FILTER_LABELS[value]}
            </option>
          ))}
        </select>
        {tagOptions.length > 0 && (
          <select
            className="field field--tag"
            aria-label="Filter by tag"
            value={tag ?? ''}
            onChange={(event) => onTagChange(event.target.value || null)}
          >
            <option value="">All tags</option>
            {tagOptions.map((option) => (
              <option key={option.tag} value={option.tag}>
                {option.tag} ({option.count})
              </option>
            ))}
          </select>
        )}
        <input
          type="search"
          className="field field--search"
          placeholder="Filter by name, node, IP or tag"
          aria-label="Filter by name, node, IP address or tag"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </div>
    </div>
  );
}
