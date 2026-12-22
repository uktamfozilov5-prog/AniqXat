#!/usr/bin/env bash
set -euo pipefail

node --input-type=module <<'NODE'
import dotenv from 'dotenv';
import { spawnSync } from 'node:child_process';

const env = dotenv.config({ path: '.env' }).parsed ?? {};
const token = env.TELEGRAM_BOT_TOKEN?.trim().replace(/^['"]|['"]$/g, '');
const secret = env.TELEGRAM_WEBHOOK_SECRET?.trim().replace(/^['"]|['"]$/g, '');
if (!token || !secret) {
  console.error('TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET must both be set in .env');
  process.exit(1);
}
if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
  console.error('TELEGRAM_WEBHOOK_SECRET must contain 1-256 ASCII letters, digits, underscores, or hyphens.');
  process.exit(1);
}

const config = [
  `url = "https://api.telegram.org/bot${token}/setWebhook"`,
  'request = "POST"',
  'data-urlencode = "url=https://aniqxat.netlify.app/.netlify/functions/telegram"',
  `data-urlencode = "secret_token=${secret}"`,
  'silent',
  'show-error',
  '',
].join('\n');
const result = spawnSync('curl.exe', ['--config', '-'], { input: config, encoding: 'utf8' });
if (result.error || result.status !== 0) {
  console.error('Could not connect to Telegram API with curl.exe.');
  process.exit(1);
}
try {
  const data = JSON.parse(result.stdout);
  if (!data.ok) {
    console.error(`Telegram rejected setWebhook (${data.error_code ?? 'unknown'}): ${data.description ?? 'No description'}`);
    process.exit(1);
  }
  console.log('Webhook registered:', data.result.url);
} catch {
  console.error('Telegram returned an unreadable response.');
  process.exit(1);
}
NODE
