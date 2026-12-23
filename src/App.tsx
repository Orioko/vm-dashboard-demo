import { Dashboard } from './components/Dashboard';
import { SessionGate } from './components/SessionGate';

export function App() {
  return (
    <SessionGate>
      <Dashboard />
    </SessionGate>
  );
}
