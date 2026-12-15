import { formatCount } from '../../format';
import { MAX_VMS_PER_ACTION } from './vmActions';

interface GridFooterProps {
  selectedCount: number;
  shownCount: number;
  totalCount: number;
  liveOrder: boolean;
  onClearSelection: () => void;
}

export function GridFooter({ selectedCount, shownCount, totalCount, liveOrder, onClearSelection }: GridFooterProps) {
  return (
    <div className="grid-footer">
      <span>
        {selectedCount > 0 && (
          <>
            {formatCount(selectedCount)} selected
            <button type="button" className="link-button" onClick={onClearSelection}>
              Clear selection
            </button>
            {selectedCount > MAX_VMS_PER_ACTION && (
              <span className="grid-footer__warning">
                Actions are limited to {formatCount(MAX_VMS_PER_ACTION)} VMs at a time
              </span>
            )}
          </>
        )}
      </span>
      <span>
        {shownCount === totalCount
          ? `${formatCount(shownCount)} items`
          : `${formatCount(shownCount)} of ${formatCount(totalCount)} items`}
        {liveOrder && ' · order refreshes every second'}
      </span>
    </div>
  );
}
