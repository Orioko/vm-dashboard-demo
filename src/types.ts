export type VmStatus = 'running' | 'stopped' | 'paused' | 'starting' | 'stopping' | 'rebooting' | 'error' | 'unknown';

export interface Vm {
  id: string;
  name: string;
  cluster: string;
  host: string;
  ipAddress: string | null;
  os: string | null;
  tags: string[];
  status: VmStatus;
  cpuUsage: number;
  memoryMb: number;
  memoryUsage: number;
  lastBackup: LastBackup;
  updatedAt: number;
}

// The time of the newest backup. `unknown` when some backups may be hidden from the API token.
export type LastBackup = number | 'never' | 'unknown';

export type VmAction = 'start' | 'stop' | 'reboot' | 'forceStop';

export type InventoryScope =
  { kind: 'all' } | { kind: 'cluster'; name: string } | { kind: 'node'; cluster: string; name: string };

export type TaskStatus = 'running' | 'succeeded' | 'failed' | 'unknown';

export interface Task {
  id: string;
  vmId: string | null;
  vmName: string;
  action: string;
  initiator: string | null;
  status: TaskStatus;
  progress: number | null;
  error: string | null;
  startedAt: number;
  finishedAt: number | null;
}

export interface VmDetails {
  cpuCount: number | null;
  startedAt: number | null;
  startOnBoot: boolean;
  description: string | null;
  disks: { name: string; storage: string | null; size: string | null }[];
  networks: { name: string; bridge: string | null; macAddress: string | null }[];
  backups: { storage: string; createdAt: number; sizeBytes: number | null; protected: boolean }[] | null;
  backupScheduled: boolean | null;
}

export interface Snapshot {
  name: string;
  description: string | null;
  createdAt: number | null;
  withMemory: boolean;
  current: boolean;
}

export interface VmSnapshotList {
  items: Snapshot[];
  supported: boolean;
  permitted: boolean;
}

export type SnapshotRequest = { vmId: string; name: string } & (
  | { operation: 'create'; description: string; withMemory: boolean }
  | { operation: 'rollback'; start: boolean }
  | { operation: 'delete' }
);

export type MetricsRange = 'hour' | 'day' | 'week';

export interface MetricPoint {
  time: number;
  cpu: number | null;
  memory: number | null;
  netIn: number | null;
  netOut: number | null;
  diskRead: number | null;
  diskWrite: number | null;
}

export interface BackendInfo {
  name: string;
  readOnly: boolean;
  simulation: boolean;
  maxVmsPerAction: number;
}

export interface SessionInfo {
  authRequired: boolean;
  user: { name: string; role: 'viewer' | 'operator' } | null;
}

export interface SourceState {
  status: 'connecting' | 'ok' | 'unreachable';
  error: string | null;
  lastSuccessAt: number | null;
}

export const TRANSITIONAL_STATUSES: ReadonlySet<VmStatus> = new Set(['starting', 'stopping', 'rebooting']);

export const ALLOWED_ACTIONS: Record<VmStatus, readonly VmAction[]> = {
  running: ['stop', 'reboot', 'forceStop'],
  stopped: ['start'],
  paused: ['start', 'forceStop'],
  error: ['start', 'stop', 'forceStop'],
  starting: [],
  stopping: ['forceStop'],
  rebooting: [],
  unknown: [],
};
