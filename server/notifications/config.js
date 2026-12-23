import { readFileSync } from 'node:fs';

const TOKEN_PATTERN = /^\d+:[\w-]{30,}$/;
const CHAT_PATTERN = /^(?:-?\d+|@\w+)$/;

export function readTelegramToken(env) {
  const token = env.TELEGRAM_BOT_TOKEN_FILE
    ? readFileSync(env.TELEGRAM_BOT_TOKEN_FILE, 'utf8').trim()
    : env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  if (!TOKEN_PATTERN.test(token))
    throw new Error('TELEGRAM_BOT_TOKEN must look like 123456789:AAAA…, as BotFather gave it');
  return token;
}

export function readTelegramConfig(env) {
  const token = readTelegramToken(env);
  const chatId = env.TELEGRAM_CHAT_ID?.trim() || null;

  if (!token && !chatId) return null;
  if (!token) throw new Error('TELEGRAM_CHAT_ID is set, but TELEGRAM_BOT_TOKEN is not');
  if (!chatId) throw new Error('TELEGRAM_CHAT_ID is not set. Find it with: npm run telegram -- chats');
  if (!CHAT_PATTERN.test(chatId)) throw new Error('TELEGRAM_CHAT_ID must be a number or @channel');
  return { token, chatId };
}
