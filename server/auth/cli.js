import { parseArgs } from 'node:util';

import { hashPassword } from './passwords.js';
import { readNewPassword } from './readPassword.js';
import { assertUser, readUsers, ROLES, writeUsers } from './usersFile.js';

const MIN_PASSWORD_LENGTH = 10;
const USAGE = `Usage:
  npm run users -- list
  npm run users -- add <name> --role <${ROLES.join('|')}>   (also changes the password or role)
  npm run users -- remove <name>

The users file is taken from AUTH_USERS_FILE.`;

async function addUser(file, name, role) {
  assertUser({ name, role, passwordHash: '' });

  const password = await readNewPassword(`Password for ${name}: `);
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`The password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }

  const others = readUsers(file).filter((user) => user.name !== name);
  writeUsers(file, [...others, { name, role, passwordHash: await hashPassword(password) }]);
  console.log(`Saved ${name} (${role}) to ${file}`);
}

function removeUser(file, name) {
  const users = readUsers(file);
  const remaining = users.filter((user) => user.name !== name);
  if (remaining.length === users.length) throw new Error(`There is no user ${name}`);

  writeUsers(file, remaining);
  console.log(`Removed ${name}`);
}

async function run() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { role: { type: 'string', default: 'viewer' } },
  });
  const [command, name] = positionals;
  const file = process.env.AUTH_USERS_FILE;
  if (!file) throw new Error(`AUTH_USERS_FILE is not set.\n\n${USAGE}`);

  if (command === 'list') {
    for (const user of readUsers(file)) console.log(`${user.name}\t${user.role}`);
  } else if (command === 'add' && name) {
    await addUser(file, name, values.role);
  } else if (command === 'remove' && name) {
    removeUser(file, name);
  } else {
    throw new Error(USAGE);
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
