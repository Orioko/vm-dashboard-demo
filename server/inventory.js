import { createPicker } from './random.js';

const OPERATING_SYSTEMS = [
  'Ubuntu 24.04 LTS',
  'Debian 12',
  'Red Hat Enterprise Linux 9',
  'Alpine Linux 3.20',
  'Windows Server 2022',
  'Windows 11 Enterprise',
];
const ROLES = ['web', 'db', 'cache', 'vdi', 'build', 'mail', 'proxy', 'queue'];
const MEMORY_SIZES_MB = [2048, 4096, 8192, 16384, 32768];
const NODE_COUNT = 64;
const NODES_PER_CLUSTER = 32;

// Derived from the number, not from `random`, so that the rest of the generated inventory does not depend on tags.
function tagsFor(index) {
  if (index % 9 === 0) return [];
  const environment = ['production', 'production', 'staging', 'production', 'testing'][index % 5];
  const tags = [environment];
  if (index % 4 === 0) tags.push('backup');
  if (index % 7 === 0) tags.push('monitored');
  if (environment === 'production' && index % 11 === 0) tags.push('critical');
  return tags.sort();
}

const HOUR_MS = 3_600_000;

function lastBackupFor(index, now) {
  if (index % 13 === 0) return 'never';
  if (index % 10 === 0) return now - (9 + (index % 30)) * 24 * HOUR_MS;
  return now - (2 + (index % 7)) * HOUR_MS;
}

export function createInventory(count, random) {
  const pick = createPicker(random);
  const vms = new Map();

  for (let i = 1; i <= count; i++) {
    const number = String(i).padStart(5, '0');
    const nodeIndex = i % NODE_COUNT;
    const clusterIndex = Math.floor(nodeIndex / NODES_PER_CLUSTER);
    const roll = random();
    const status = roll < 0.75 ? 'running' : roll < 0.95 ? 'stopped' : 'paused';
    const running = status === 'running';

    vms.set(`vm-${number}`, {
      id: `vm-${number}`,
      name: `${pick(ROLES)}-${number}`,
      cluster: `cluster-${String.fromCharCode(97 + clusterIndex)}`,
      host: `node-${String(nodeIndex + 1).padStart(2, '0')}`,
      ipAddress: `10.${10 + clusterIndex}.${Math.floor(i / 250)}.${(i % 250) + 2}`,
      os: pick(OPERATING_SYSTEMS),
      tags: tagsFor(i),
      status,
      cpuUsage: running ? Math.round(random() * 100) : 0,
      memoryMb: pick(MEMORY_SIZES_MB),
      memoryUsage: running ? Math.round(random() * 100) : 0,
      lastBackup: lastBackupFor(i, Date.now()),
      updatedAt: Date.now(),
    });
  }

  return vms;
}
