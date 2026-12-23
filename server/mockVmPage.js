const RANGES = {
  hour: { points: 60, stepMs: 60_000 },
  day: { points: 240, stepMs: 360_000 },
  week: { points: 168, stepMs: 3_600_000 },
};
const DAY_MS = 86_400_000;

function hash(text) {
  let value = 7;
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b) >>> 0;
  return (value ^ (value >>> 16)) >>> 0;
}

const GB = 1024 ** 3;

function mockBackups({ lastBackup }, seed) {
  if (typeof lastBackup !== 'number') return [];
  return Array.from({ length: 5 }, (_, index) => ({
    storage: 'backup-nfs',
    createdAt: lastBackup - index * DAY_MS,
    sizeBytes: Math.round((6 + (seed % 40) - index * 0.2) * GB),
    protected: false,
  }));
}

const hex = (value) => (value & 0xff).toString(16).padStart(2, '0').toUpperCase();

export function mockVmDetails(vm, now = Date.now()) {
  const seed = hash(vm.id);
  return {
    cpuCount: 2 ** (1 + (seed % 4)),
    startedAt: vm.status === 'running' ? now - (1 + (seed % 90)) * (DAY_MS / 3) : null,
    startOnBoot: seed % 3 !== 0,
    description: null,
    disks: [{ name: 'scsi0', storage: 'ceph-ssd', size: `${32 * (1 + (seed % 8))}G` }],
    networks: [
      { name: 'net0', bridge: 'vmbr0', macAddress: `BC:24:11:${hex(seed)}:${hex(seed >> 8)}:${hex(seed >> 16)}` },
    ],
    backups: mockBackups(vm, seed),
    backupScheduled: vm.lastBackup !== 'never',
  };
}

// The shape depends only on time, so it does not change between requests; the last point matches the current usage.
export function mockVmMetrics(vm, range, now = Date.now()) {
  const { points, stepMs } = RANGES[range];
  const seed = hash(vm.id);
  const last = Math.floor(now / stepMs) * stepMs;
  const running = vm.status === 'running';

  const noise = (time, salt) => (hash(`${seed}:${salt}:${time}`) % 1000) / 1000;
  const wave = (time, salt) => {
    const daily = Math.sin(((time % DAY_MS) / DAY_MS) * 2 * Math.PI + (seed % 7) + salt);
    return Math.max(0, 0.45 + 0.25 * daily + 0.25 * (noise(time, salt) - 0.5));
  };

  const endingAt = (current, time, salt) =>
    Math.max(0, Math.min(100, current + (wave(time, salt) - wave(last, salt)) * 60));

  return Array.from({ length: points }, (_, index) => {
    const time = last - (points - 1 - index) * stepMs;
    if (!running) return { time, cpu: null, memory: null, netIn: null, netOut: null, diskRead: null, diskWrite: null };
    return {
      time,
      cpu: endingAt(vm.cpuUsage, time, 1),
      memory: endingAt(vm.memoryUsage, time, 2),
      netIn: wave(time, 3) * 4_000_000,
      netOut: wave(time, 4) * 1_500_000,
      diskRead: wave(time, 5) * 900_000,
      diskWrite: wave(time, 6) * 2_200_000,
    };
  });
}
