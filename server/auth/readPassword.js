import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

async function readFromPipe() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString().split(/\r?\n/)[0];
}

async function askHidden(question) {
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const prompt = createInterface({ input: process.stdin, output: silent, terminal: true });
  prompt.on('SIGINT', () => process.exit(130));

  process.stdout.write(question);
  try {
    return await prompt.question('');
  } finally {
    prompt.close();
    process.stdout.write('\n');
  }
}

export async function readNewPassword(question) {
  if (!process.stdin.isTTY) return readFromPipe();

  const password = await askHidden(question);
  if ((await askHidden('Repeat the password: ')) !== password) throw new Error('The passwords do not match');
  return password;
}
