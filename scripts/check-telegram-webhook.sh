#!/usr/bin/env bash
set -euo pipefail

node --input-type=module <<'NODE'
import dotenv from 'dotenv';
import { spawnSync } from 'node:child_process';

const env = dotenv.config({ path: '.env' }).parsed ?? {};
const token = env.TELEGRAM_BOT_TOKEN?.trim().replace(/^['"]|['"]$/g, '');
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is missing from .env');
  process.exit(1);
}

const config = [
  `url = "https://api.telegram.org/bot${token}/getWebhookInfo"`,
  'silent',
  'show-error',
  'request = "GET"',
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
    console.error(`Telegram rejected getWebhookInfo (${data.error_code ?? 'unknown'}): ${data.description ?? 'No description'}`);
    process.exit(1);
  }
  const info = data.result;
  console.log(JSON.stringify({
    ok: true,
    url: info.url,
    pending_update_count: info.pending_update_count,
    last_error_date: info.last_error_date ?? null,
    last_error_message: info.last_error_message ?? null,
  }, null, 2));
} catch {
  console.error('Telegram returned an unreadable response.');
  process.exit(1);
}
NODE
