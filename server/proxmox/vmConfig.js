const VM_DISK = /^(?:scsi|sata|ide|virtio|efidisk|tpmstate)\d+$/;
const CONTAINER_DISK = /^(?:rootfs|mp\d+)$/;
const MAC_ADDRESS = /^[0-9a-f]{2}(?::[0-9a-f]{2}){5}$/i;

const options = (value) =>
  Object.fromEntries(
    value.split(',').map((part) => {
      const separator = part.indexOf('=');
      return separator === -1 ? ['', part] : [part.slice(0, separator), part.slice(separator + 1)];
    }),
  );

const byName = ([a], [b]) => a.localeCompare(b, 'en', { numeric: true });

export function readDisks(type, config) {
  const pattern = type === 'lxc' ? CONTAINER_DISK : VM_DISK;
  return Object.entries(config)
    .filter(([name, value]) => pattern.test(name) && !value.includes('media=cdrom') && !value.startsWith('none'))
    .sort(byName)
    .map(([name, value]) => ({
      name,
      storage: value.includes(':') ? value.split(':')[0] : null,
      size: options(value).size ?? null,
    }));
}

export function readNetworks(config) {
  return Object.entries(config)
    .filter(([name]) => /^net\d+$/.test(name))
    .sort(byName)
    .map(([name, value]) => {
      const fields = options(value);
      return {
        name: fields.name ?? name,
        bridge: fields.bridge ?? null,
        macAddress: fields.hwaddr ?? Object.values(fields).find((field) => MAC_ADDRESS.test(field)) ?? null,
      };
    });
}

// Only named fields leave the server: a config may also hold cloud-init keys and passwords.
export function toVmDetails(guest, config, now) {
  return {
    cpuCount: guest.maxcpu ?? null,
    // Right after a start Proxmox still reports an uptime of zero.
    startedAt: guest.uptime > 0 || guest.status === 'running' ? now - (guest.uptime ?? 0) * 1000 : null,
    startOnBoot: Number(config.onboot ?? 0) === 1,
    tags: (guest.tags ?? '').split(/[;, ]+/).filter(Boolean),
    description: config.description?.trim() || null,
    disks: readDisks(guest.type, config),
    networks: readNetworks(config),
  };
}
