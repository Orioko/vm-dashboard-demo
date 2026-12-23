import { formatCount } from '../../format';

interface GridFooterProps {
  selectedCount: number;
  shownCount: number;
  totalCount: number;
  actionLimit: number | null;
  liveOrder: boolean;
  onClearSelection: () => void;
}

export function GridFooter({
  selectedCount,
  shownCount,
  totalCount,
  actionLimit,
  liveOrder,
  onClearSelection,
}: GridFooterProps) {
  return (
    <div className="grid-footer">
      <span>
        {selectedCount > 0 && (
          <>
            {formatCount(selectedCount)} selected
            <button type="button" className="link-button" onClick={onClearSelection}>
              Clear selection
            </button>
            {actionLimit !== null && selectedCount > actionLimit && (
              <span className="grid-footer__warning">
                Actions are limited to {formatCount(actionLimit)} VMs at a time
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
