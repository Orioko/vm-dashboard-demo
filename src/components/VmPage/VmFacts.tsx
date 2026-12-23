import type { ReactNode } from 'react';

import { useNow } from '../../hooks/useNow';
import { useRemote } from '../../hooks/useRemote';
import type { Vm, VmDetails } from '../../types';
import { TagList } from '../TagList';
import { VmBackups } from './VmBackups';
import { formatCores, formatDateTime, formatMemory, formatUptime } from './format';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="vm-facts__item">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

interface VmFactsProps {
  vm: Vm;
  vmPath: string;
  onTagSelect: (tag: string) => void;
}

export function VmFacts({ vm, vmPath, onTagSelect }: VmFactsProps) {
  const { data, error } = useRemote<VmDetails>(`${vmPath}/details`, { refreshMs: 60_000, refreshKey: vm.status });
  const now = useNow(30_000);
  const pending = error ? '—' : '…';

  return (
    <section aria-label="Configuration">
      {error && (
        <p className="vm-page__error" role="alert">
          Could not load the configuration: {error}
        </p>
      )}
      <dl className="vm-facts">
        <Fact label="Node">
          {vm.cluster} / {vm.host}
        </Fact>
        <Fact label="IP address">{vm.ipAddress ?? '—'}</Fact>
        <Fact label="Guest OS">{vm.os ?? '—'}</Fact>
        <Fact label="Uptime">
          {!data && pending}
          {data &&
            (data.startedAt === null ? (
              '—'
            ) : (
              <span title={`Since ${formatDateTime(data.startedAt)}`}>{formatUptime(now - data.startedAt)}</span>
            ))}
        </Fact>
        <Fact label="CPU">
          {data ? (data.cpuCount === null ? '—' : formatCores(data.cpuCount)) : pending}, {vm.cpuUsage}% used
        </Fact>
        <Fact label="Memory">
          {formatMemory(vm.memoryMb)}, {vm.memoryUsage}% used
        </Fact>
        <Fact label="Disks">
          {!data && pending}
          {data?.disks.length === 0 && '—'}
          {data?.disks.map((disk) => (
            <span key={disk.name} className="vm-facts__line">
              {disk.name}: {disk.size ?? 'size unknown'}
              {disk.storage && ` on ${disk.storage}`}
            </span>
          ))}
        </Fact>
        <Fact label="Network">
          {!data && pending}
          {data?.networks.length === 0 && '—'}
          {data?.networks.map((network) => (
            <span key={network.name} className="vm-facts__line">
              {network.name}: {network.bridge ?? '—'} {network.macAddress}
            </span>
          ))}
        </Fact>
        <Fact label="Last backup">
          <VmBackups lastBackup={vm.lastBackup} details={data} />
        </Fact>
        <Fact label="Starts with the node">{data ? (data.startOnBoot ? 'Yes' : 'No') : pending}</Fact>
        <Fact label="Tags">
          <TagList tags={vm.tags} onSelect={onTagSelect} />
        </Fact>
      </dl>
      {data?.description && <p className="vm-page__description">{data.description}</p>}
    </section>
  );
}
