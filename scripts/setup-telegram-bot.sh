#!/usr/bin/env bash
set -euo pipefail

node --input-type=module <<'NODE'
import dotenv from 'dotenv';
import { spawnSync } from 'node:child_process';

const env = dotenv.config({ path: '.env' }).parsed ?? {};
const token = env.TELEGRAM_BOT_TOKEN?.trim().replace(/^['"]|['"]$/g, '');
const siteUrl = (env.SITE_URL || 'https://aniqxat.netlify.app/').trim();
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is missing from .env');
  process.exit(1);
}

const quote = (value) => `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;

function call(method, params) {
  const config = [
    `url = ${quote(`https://api.telegram.org/bot${token}/${method}`)}`,
    'request = "POST"',
    ...Object.entries(params).map(([key, value]) => `data-urlencode = ${quote(`${key}=${typeof value === 'string' ? value : JSON.stringify(value)}`)}`),
    'silent',
    'show-error',
    '',
  ].join('\n');
  const result = spawnSync('curl.exe', ['--config', '-'], { input: config, encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    console.error(`${method}: could not connect to Telegram API with curl.exe.`);
    process.exit(1);
  }
  const data = JSON.parse(result.stdout);
  if (!data.ok) {
    console.error(`${method} rejected (${data.error_code ?? 'unknown'}): ${data.description ?? 'No description'}`);
    process.exit(1);
  }
  console.log(`${method}: ok`);
}

call('setMyCommands', { commands: [
  { command: 'start', description: 'Начать' },
  { command: 'help', description: 'Как пользоваться' },
  { command: 'privacy', description: 'Конфиденциальность' },
] });
call('setMyCommands', { language_code: 'uz', commands: [
  { command: 'start', description: 'Boshlash' },
  { command: 'help', description: 'Qanday foydalanish' },
  { command: 'privacy', description: 'Maxfiylik' },
] });
call('setMyDescription', { description: 'Пришлите фото или PDF квитанции или официального письма — объясню простыми словами: что это, сколько платить, до какого срока и что делать.' });
call('setMyDescription', { language_code: 'uz', description: 'Kvitansiya yoki rasmiy xatning rasmi yoki PDF faylini yuboring — oddiy tilda tushuntiraman: bu nima, qancha to‘lash kerak, qaysi muddatgacha va nima qilish kerak.' });
call('setMyShortDescription', { short_description: 'Объясняю квитанции и письма простыми словами' });
call('setMyShortDescription', { language_code: 'uz', short_description: 'Kvitansiya va xatlarni oddiy tilda tushuntiraman' });
call('setChatMenuButton', { menu_button: { type: 'web_app', text: 'AniqXat', web_app: { url: siteUrl } } });
NODE
