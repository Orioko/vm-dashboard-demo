import './BackupAge.css';

import { useNow } from '../hooks/useNow';
import type { LastBackup } from '../types';
import { backupAge, isOldBackup } from './backupStatus';
import { AlertIcon } from './Icons';
import { formatDateTime } from './VmPage/format';

function explain(lastBackup: LastBackup) {
  if (lastBackup === 'unknown') return 'The backups could not be read, or the API token cannot see them';
  if (lastBackup === 'never') return undefined;
  return formatDateTime(lastBackup);
}

export function BackupAge({ lastBackup }: { lastBackup: LastBackup }) {
  const now = useNow(60_000);
  const warn = lastBackup === 'never' || isOldBackup(lastBackup, now);

  return (
    <span className={`backup-age${warn ? ' backup-age--warn' : ''}`} title={explain(lastBackup)}>
      {warn && <AlertIcon />}
      {backupAge(lastBackup, now)}
    </span>
  );
}
