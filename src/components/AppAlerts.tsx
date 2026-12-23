import './AppAlerts.css';

import { useAppDispatch, useAppSelector } from '../store';
import { resync } from '../store/resync';
import { actionErrorDismissed } from '../store/tasksSlice';
import { AlertIcon, ErrorIcon } from './Icons';

const formatTime = (timestamp: number) => new Date(timestamp).toLocaleTimeString('en-GB');

export function AppAlerts() {
  const dispatch = useAppDispatch();
  const connection = useAppSelector((state) => state.connection.status);
  const hasData = useAppSelector((state) => state.vms.ids.length > 0);
  const loadError = useAppSelector((state) => (state.vms.loadStatus === 'failed' ? state.vms.error : null));
  const source = useAppSelector((state) => state.vms.source);
  const actionError = useAppSelector((state) => state.tasks.actionError);

  return (
    <>
      {connection === 'reconnecting' && hasData && (
        <div className="app-alert app-alert--warning" role="alert">
          <AlertIcon />
          <span>Connection to the server was lost. The inventory may be out of date. Reconnecting…</span>
        </div>
      )}
      {connection === 'open' && source?.status === 'unreachable' && (
        <div className="app-alert app-alert--warning" role="alert">
          <AlertIcon />
          <span>
            {source.error}.{' '}
            {source.lastSuccessAt
              ? `Showing the inventory as of ${formatTime(source.lastSuccessAt)}.`
              : 'No data has been received yet.'}{' '}
            Retrying…
          </span>
        </div>
      )}
      {connection === 'open' && loadError && (
        <div className="app-alert app-alert--danger" role="alert">
          <ErrorIcon />
          <span>
            {hasData ? 'Could not refresh the inventory, it may be out of date' : 'Could not load the inventory'}:{' '}
            {loadError}
          </span>
          <button type="button" className="link-button" onClick={() => dispatch(resync('manual'))}>
            Retry
          </button>
        </div>
      )}
      {actionError && (
        <div className="app-alert app-alert--danger" role="alert">
          <ErrorIcon />
          <span>{actionError}</span>
          <button
            type="button"
            className="app-alert__close"
            aria-label="Dismiss"
            onClick={() => dispatch(actionErrorDismissed())}
          >
            ×
          </button>
        </div>
      )}
    </>
  );
}
