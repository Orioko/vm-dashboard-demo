import type { LastBackup, VmDetails } from '../../types';
import { BackupAge } from '../BackupAge';
import { formatBytes } from './format';

interface VmBackupsProps {
  lastBackup: LastBackup;
  details: VmDetails | null;
}

export function VmBackups({ lastBackup, details }: VmBackupsProps) {
  const newest = details?.backups?.[0];
  const count = details?.backups?.length ?? 0;

  return (
    <>
      <span className="vm-facts__line">
        {lastBackup === 'unknown' ? 'Not visible to the API token' : <BackupAge lastBackup={lastBackup} />}
      </span>
      {newest && (
        <span className="vm-facts__line vm-page__muted">
          {newest.sizeBytes !== null && `${formatBytes(newest.sizeBytes)} `}on {newest.storage}, {count} in total
        </span>
      )}
      {details?.backupScheduled === false && (
        <span className="vm-facts__line vm-page__muted">Not in any backup job</span>
      )}
    </>
  );
}
