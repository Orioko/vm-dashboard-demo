import type { InventoryScope, VmStatus } from './types';

export const SORTABLE_COLUMNS = [
  'name',
  'status',
  'host',
  'ipAddress',
  'os',
  'tags',
  'cpuUsage',
  'memoryUsage',
  'lastBackup',
] as const;
export type SortableColumn = (typeof SORTABLE_COLUMNS)[number];

type StateFilterValue = 'all' | VmStatus;

export const STATE_FILTERS = [
  'all',
  'running',
  'stopped',
  'paused',
  'error',
  'unknown',
] as const satisfies readonly StateFilterValue[];
export type StateFilter = (typeof STATE_FILTERS)[number];

export const BACKUP_FILTERS = ['all', 'none', 'old'] as const;
export type BackupFilter = (typeof BACKUP_FILTERS)[number];

export interface ViewState {
  scope: InventoryScope;
  sort: { id: SortableColumn; desc: boolean };
  stateFilter: StateFilter;
  tag: string | null;
  backupFilter: BackupFilter;
  query: string;
  vmId: string | null;
}

export const DEFAULT_VIEW: ViewState = {
  scope: { kind: 'all' },
  sort: { id: 'name', desc: false },
  stateFilter: 'all',
  tag: null,
  backupFilter: 'all',
  query: '',
  vmId: null,
};

const NAME_PATTERN = /^[\w.-]+$/;
const TAG_PATTERN = /^\w[\w+.-]{0,99}$/;
const VM_ID_PATTERN = /^[\w-]+(?:\/[\w-]+)?$/;

const isOneOf = <T extends string>(list: readonly T[], value: string | null): value is T =>
  value !== null && (list as readonly string[]).includes(value);

export function scopeToParam(scope: InventoryScope): string | null {
  if (scope.kind === 'cluster') return scope.name;
  if (scope.kind === 'node') return `${scope.cluster}/${scope.name}`;
  return null;
}

function parseScope(value: string | null): InventoryScope {
  if (!value) return DEFAULT_VIEW.scope;

  const parts = value.split('/');
  if (!parts.every((part) => NAME_PATTERN.test(part))) return DEFAULT_VIEW.scope;
  if (parts.length === 1) return { kind: 'cluster', name: parts[0] };
  if (parts.length === 2) return { kind: 'node', cluster: parts[0], name: parts[1] };
  return DEFAULT_VIEW.scope;
}

function parseSort(value: string | null): ViewState['sort'] {
  if (!value) return DEFAULT_VIEW.sort;

  const desc = value.startsWith('-');
  const id = desc ? value.slice(1) : value;
  return isOneOf(SORTABLE_COLUMNS, id) ? { id, desc } : DEFAULT_VIEW.sort;
}

export function parseViewState(search: string): ViewState {
  const params = new URLSearchParams(search);
  const state = params.get('state');
  const tag = params.get('tag');
  const backup = params.get('backup');
  const vmId = params.get('vm');

  return {
    scope: parseScope(params.get('scope')),
    sort: parseSort(params.get('sort')),
    stateFilter: isOneOf(STATE_FILTERS, state) ? state : DEFAULT_VIEW.stateFilter,
    tag: tag !== null && TAG_PATTERN.test(tag) ? tag : null,
    backupFilter: isOneOf(BACKUP_FILTERS, backup) ? backup : DEFAULT_VIEW.backupFilter,
    query: params.get('q')?.slice(0, 100) ?? '',
    vmId: vmId !== null && VM_ID_PATTERN.test(vmId) ? vmId : null,
  };
}

export function serializeViewState(view: ViewState): string {
  const params = new URLSearchParams();

  const scope = scopeToParam(view.scope);
  if (scope) params.set('scope', scope);
  if (view.sort.id !== DEFAULT_VIEW.sort.id || view.sort.desc !== DEFAULT_VIEW.sort.desc) {
    params.set('sort', `${view.sort.desc ? '-' : ''}${view.sort.id}`);
  }
  if (view.stateFilter !== DEFAULT_VIEW.stateFilter) params.set('state', view.stateFilter);
  if (view.tag) params.set('tag', view.tag);
  if (view.backupFilter !== DEFAULT_VIEW.backupFilter) params.set('backup', view.backupFilter);
  if (view.query) params.set('q', view.query);
  if (view.vmId) params.set('vm', view.vmId);

  const search = params.toString();
  return search ? `?${search}` : '';
}
