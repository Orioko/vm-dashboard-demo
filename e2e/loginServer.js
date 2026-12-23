import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { hashPassword } from '../server/auth/passwords.js';
import { writeUsers } from '../server/auth/usersFile.js';
import accounts from './users.json' with { type: 'json' };

const file = path.join(mkdtempSync(path.join(tmpdir(), 'vm-dashboard-e2e-')), 'users.json');
const users = Object.entries(accounts).map(async ([role, { name, password }]) => ({
  name,
  role,
  passwordHash: await hashPassword(password),
}));
writeUsers(file, await Promise.all(users));

process.env.AUTH_USERS_FILE = file;
await import('../server/index.js');
