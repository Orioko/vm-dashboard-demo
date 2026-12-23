import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const ROLES = ['viewer', 'operator'];
const NAME_PATTERN = /^[\w.@-]{1,64}$/;

export function assertUser({ name, role, passwordHash }) {
  if (!NAME_PATTERN.test(name ?? '')) throw new Error('A user name may contain letters, digits and . _ @ - (up to 64)');
  if (!ROLES.includes(role)) throw new Error(`The role must be one of: ${ROLES.join(', ')}`);
  if (typeof passwordHash !== 'string') throw new Error(`User ${name} has no password hash`);
}

export function readUsers(file) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }

  const { users } = JSON.parse(text);
  if (!Array.isArray(users)) throw new Error(`${file} has no list of users`);
  users.forEach(assertUser);
  return users;
}

export function writeUsers(file, users) {
  mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, `${JSON.stringify({ users }, null, 2)}\n`, { mode: 0o600 });
  renameSync(temporary, file);
}

const fileVersion = (file) => {
  const { mtimeMs, size } = statSync(file, { throwIfNoEntry: false }) ?? {};
  return `${mtimeMs}:${size}`;
};

export function createUserDirectory(file) {
  let version = fileVersion(file);
  let users = readUsers(file);

  function refresh() {
    const current = fileVersion(file);
    if (current === version) return;

    try {
      users = readUsers(file);
      version = current;
    } catch (error) {
      console.error(`Keeping the previous users, cannot read ${file}: ${error.message}`);
    }
  }

  return {
    find(name) {
      refresh();
      return users.find((user) => user.name === name) ?? null;
    },
    count: () => users.length,
  };
}
