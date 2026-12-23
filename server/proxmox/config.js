import { readFileSync } from 'node:fs';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const TOKEN_ID_PATTERN = /^[^\s@!=]+@[^\s@!=]+![^\s@!=]+$/;

function required(env, name) {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is required to connect to Proxmox VE`);
  return value;
}

function parseUrl(value) {
  const url = new URL(value);
  const secure = url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname));
  if (!secure) throw new Error('PROXMOX_URL must use https, otherwise the API token is sent in clear text');
  return url;
}

function parseInterval(value) {
  const interval = Number(value ?? 5000);
  if (!Number.isFinite(interval) || interval < 1000) throw new Error('PROXMOX_POLL_INTERVAL_MS must be at least 1000');
  return interval;
}

export function readProxmoxConfig(env) {
  const tokenId = required(env, 'PROXMOX_TOKEN_ID');
  if (!TOKEN_ID_PATTERN.test(tokenId)) throw new Error('PROXMOX_TOKEN_ID must look like user@realm!token');

  const tokenSecret = env.PROXMOX_TOKEN_SECRET_FILE
    ? readFileSync(env.PROXMOX_TOKEN_SECRET_FILE, 'utf8').trim()
    : required(env, 'PROXMOX_TOKEN_SECRET');

  return {
    url: parseUrl(required(env, 'PROXMOX_URL')),
    tokenId,
    tokenSecret,
    ca: env.PROXMOX_CA_FILE ? readFileSync(env.PROXMOX_CA_FILE) : undefined,
    insecureTls: env.PROXMOX_INSECURE_TLS === '1',
    allowActions: env.PROXMOX_ALLOW_ACTIONS === '1',
    pollIntervalMs: parseInterval(env.PROXMOX_POLL_INTERVAL_MS),
  };
}
