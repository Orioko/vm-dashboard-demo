import { closeSync, fstatSync, mkdirSync, openSync, readSync } from 'node:fs';
import { appendFile } from 'node:fs/promises';
import path from 'node:path';

const TAIL_BYTES = 512 * 1024;

function readTail(file) {
  const handle = openSync(file, 'a+', 0o600);
  try {
    const stats = fstatSync(handle);
    if (!stats.isFile()) throw new Error(`The audit log ${file} is not a file`);

    const { size } = stats;
    const buffer = Buffer.alloc(Math.min(size, TAIL_BYTES));
    readSync(handle, buffer, 0, buffer.length, size - buffer.length);
    return buffer.toString();
  } finally {
    closeSync(handle);
  }
}

function parseLine(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

// One JSON object per line. Opening fails when the file cannot be written.
export function openAuditLog(file, now = Date.now) {
  mkdirSync(path.dirname(file), { recursive: true });
  const recent = readTail(file).split('\n').map(parseLine).filter(Boolean);
  let queue = Promise.resolve();

  function write(records) {
    const at = new Date(now()).toISOString();
    const lines = records.map((record) => `${JSON.stringify({ at, ...record })}\n`).join('');
    const written = queue.then(() => appendFile(file, lines));
    queue = written.catch(() => {});
    return written;
  }

  return { recent, write };
}
