import { guestOsName } from './mapping.js';

const REFRESH_MS = 5 * 60_000;
// A guest that has just booted may not have an address yet.
const BOOT_WINDOW_S = 5 * 60;
const BOOT_RETRY_MS = 10_000;
const CONCURRENCY = 4;

const isUsableAddress = (address) => address && !address.startsWith('127.') && !address.startsWith('169.254.');

export function pickIpv4(interfaces) {
  for (const item of interfaces ?? []) {
    if (item.name === 'lo') continue;

    const addresses = [
      item.inet?.split('/')[0],
      ...(item['ip-addresses'] ?? [])
        .filter((entry) => entry['ip-address-type'] === 'ipv4' || entry['ip-address-type'] === 'inet')
        .map((entry) => entry['ip-address']),
    ];
    const address = addresses.find(isUsableAddress);
    if (address) return address;
  }
  return null;
}

export function createGuestDetails(client, now = Date.now) {
  const cache = new Map();
  let refreshing = false;

  async function loadIpAddress({ type, node, vmid }) {
    if (type === 'lxc') return pickIpv4(await client.get(`/nodes/${node}/lxc/${vmid}/interfaces`));

    const data = await client.get(`/nodes/${node}/qemu/${vmid}/agent/network-get-interfaces`);
    return pickIpv4(data?.result);
  }

  async function load(guest) {
    const { id, type, node, vmid, status } = guest;
    const previous = cache.get(id);

    // Both requests are optional: the token may lack rights and the guest agent may not be installed.
    const [config, ipAddress] = await Promise.all([
      client.get(`/nodes/${node}/${type}/${vmid}/config`).catch(() => null),
      status === 'running' ? loadIpAddress(guest).catch(() => null) : null,
    ]);

    cache.set(id, {
      os: guestOsName(type, config?.ostype) ?? previous?.os ?? null,
      ipAddress,
      status,
      loadedAt: now(),
    });
  }

  function needsRefresh({ id, status, uptime = 0 }) {
    const details = cache.get(id);
    if (!details || details.status !== status) return true;

    const awaitingAddress = status === 'running' && !details.ipAddress && uptime < BOOT_WINDOW_S;
    return now() - details.loadedAt > (awaitingAddress ? BOOT_RETRY_MS : REFRESH_MS);
  }

  async function refresh(guests) {
    if (refreshing) return;
    refreshing = true;

    const known = new Set(guests.map((guest) => guest.id));
    for (const id of cache.keys()) {
      if (!known.has(id)) cache.delete(id);
    }

    const queue = guests.filter((guest) => guest.status !== 'unknown' && needsRefresh(guest));
    const work = async () => {
      for (let guest = queue.shift(); guest; guest = queue.shift()) await load(guest);
    };

    try {
      await Promise.all(Array.from({ length: CONCURRENCY }, work));
    } finally {
      refreshing = false;
    }
  }

  return { get: (id) => cache.get(id), refresh };
}
