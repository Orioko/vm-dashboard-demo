import './Dashboard.css';

import { useState } from 'react';

import { useViewState } from '../hooks/useViewState';
import { useRealtime } from '../realtime/useRealtime';
import { scopeToParam } from '../viewState';
import { AppAlerts } from './AppAlerts';
import { InventoryTree } from './InventoryTree';
import { Masthead } from './Masthead';
import { StatusBar } from './StatusBar';
import { TasksPanel } from './TasksPanel';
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
        <InventoryTree scope={view.scope} onScopeChange={(scope) => updateView({ scope }, 'push')} />
        <main className="content">
          <VmTable key={scopeToParam(view.scope) ?? 'all'} view={view} onViewChange={updateView} />
        </main>
      </div>

      <TasksPanel />
      <StatusBar batching={batching} onBatchingChange={setBatching} />
    </div>
  );
}
