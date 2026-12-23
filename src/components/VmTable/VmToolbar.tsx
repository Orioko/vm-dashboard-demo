import type { VmAction } from '../../types';
import { STATE_FILTERS, type StateFilter } from '../../viewState';
import { VM_ACTIONS } from './vmActions';

const STATE_FILTER_LABELS: Record<StateFilter, string> = {
  all: 'All states',
  running: 'Powered on',
  stopped: 'Powered off',
  paused: 'Suspended',
  error: 'Error',
};

interface VmToolbarProps {
  isActionAvailable: (action: VmAction) => boolean;
  stateFilter: StateFilter;
  query: string;
  onAction: (action: VmAction) => void;
  onStateFilterChange: (stateFilter: StateFilter) => void;
  onQueryChange: (query: string) => void;
}

export function VmToolbar({
  isActionAvailable,
  stateFilter,
  query,
  onAction,
  onStateFilterChange,
  onQueryChange,
}: VmToolbarProps) {
  return (
    <div className="toolbar" role="toolbar" aria-label="Virtual machine actions">
      <div className="toolbar__group">
        {VM_ACTIONS.map(({ action, label, icon }) => (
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
        <input
          type="search"
          className="field field--search"
          placeholder="Filter by name, node or IP"
          aria-label="Filter by name, node or IP address"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </div>
    </div>
  );
}
