import { readTelegramConfig, readTelegramToken } from './config.js';
import { createTelegram } from './telegram.js';

const USAGE = `Usage:
  npm run telegram -- chats   Show the chats that wrote to the bot, with their ids
  npm run telegram -- test    Send a test message`;

const chatTitle = ({ title, first_name: firstName, username, type }) =>
  `${title ?? firstName ?? username ?? 'no name'} (${type})`;

async function showChats() {
  const token = readTelegramToken(process.env);
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set');

  const updates = await createTelegram({ token }).call('getUpdates');
  const chats = new Map(
    updates
      .map((update) => (update.message ?? update.channel_post ?? update.my_chat_member)?.chat)
      .filter(Boolean)
      .map((chat) => [chat.id, chat]),
  );
  if (chats.size === 0) throw new Error('Nobody wrote to the bot yet. Open it in Telegram, press Start and try again.');
  for (const [id, chat] of chats) console.log(`TELEGRAM_CHAT_ID=${id}\t${chatTitle(chat)}`);
}

async function sendTest() {
  const config = readTelegramConfig(process.env);
  if (!config) throw new Error('TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are not set');

  await createTelegram(config).send('✅ VM Dashboard can send notifications here');
  console.log('Sent. Check Telegram.');
}

const COMMANDS = { chats: showChats, test: sendTest };

try {
  const command = COMMANDS[process.argv[2]];
  if (!command) throw new Error(USAGE);
  await command();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
