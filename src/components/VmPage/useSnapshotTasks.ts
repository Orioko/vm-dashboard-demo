import { useAppSelector } from '../../store';
import { selectAllTasks } from '../../store/tasksSlice';

const SNAPSHOT_TASKS = new Set([
  ...['qmsnapshot', 'qmdelsnapshot', 'qmrollback'],
  ...['vzsnapshot', 'vzdelsnapshot', 'vzrollback'],
]);

// `finishedKey` changes when a snapshot task of the machine ends, which is when the list has to be read again.
export function useSnapshotTasks(vmId: string) {
  const busy = useAppSelector((state) =>
    selectAllTasks(state).some(
      (task) => task.vmId === vmId && task.status === 'running' && SNAPSHOT_TASKS.has(task.action),
    ),
  );
  const finishedKey = useAppSelector((state) =>
    selectAllTasks(state)
      .filter((task) => task.vmId === vmId && task.status !== 'running' && SNAPSHOT_TASKS.has(task.action))
      .map((task) => task.id)
      .join(),
  );
  return { busy, finishedKey };
}
