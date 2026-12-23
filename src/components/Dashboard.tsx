import './Dashboard.css';

import { useState } from 'react';

import { useViewState } from '../hooks/useViewState';
import { useRealtime } from '../realtime/useRealtime';
import { DEFAULT_VIEW, scopeToParam } from '../viewState';
import { AppAlerts } from './AppAlerts';
import { InventoryTree } from './InventoryTree';
import { Masthead } from './Masthead';
import { StatusBar } from './StatusBar';
import { TasksPanel } from './TasksPanel';
import { VmPage } from './VmPage/VmPage';
import { VmTable } from './VmTable/VmTable';

export function Dashboard() {
  const [batching, setBatching] = useState(true);
  const [view, updateView] = useViewState();
  useRealtime({ batching });

  return (
    <div className="app">
      <Masthead />
      <AppAlerts />

      <div className="workspace">
        <InventoryTree scope={view.scope} onScopeChange={(scope) => updateView({ scope, vmId: null }, 'push')} />
        <main className="content">
          {view.vmId ? (
            <VmPage
              key={view.vmId}
              vmId={view.vmId}
              onClose={() => updateView({ vmId: null }, 'push')}
              onTagSelect={(tag) => updateView({ ...DEFAULT_VIEW, sort: view.sort, tag }, 'push')}
            />
          ) : (
            <VmTable key={scopeToParam(view.scope) ?? 'all'} view={view} onViewChange={updateView} />
          )}
        </main>
      </div>

      <TasksPanel />
      <StatusBar batching={batching} onBatchingChange={setBatching} />
    </div>
  );
}
