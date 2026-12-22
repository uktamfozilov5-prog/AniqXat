import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildReply, handler, parseCommand } from '../netlify/functions/telegram.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Telegram bot replies', () => {
  it('parses command name, bot suffix, and parameters', () => {
    expect(parseCommand('/Help@aniqxat_bot')).toBe('help');
    expect(parseCommand('/start parameter')).toBe('start');
    expect(parseCommand('hello')).toBeNull();
    expect(parseCommand(undefined)).toBeNull();
  });

  it('builds Russian and Uzbek replies with the configured site URL', () => {
    vi.stubEnv('SITE_URL', 'https://example.netlify.app/mini');
    const ru = buildReply('start', 'ru');
    const uz = buildReply('help', 'uz');
    expect(ru.text).toContain('Сфотографируйте квитанцию');
    expect(ru.reply_markup.inline_keyboard[0][0]).toEqual({ text: 'Открыть AniqXat', web_app: { url: 'https://example.netlify.app/mini' } });
    expect(uz.text).toContain('Foydalanish');
    expect(uz.reply_markup.inline_keyboard[0][0].text).toBe('AniqXat ochish');
  });
});

describe('Telegram webhook handler', () => {
  const secret = 'test-webhook-secret';
  const privateUpdate = (text: string, language_code = 'ru') => JSON.stringify({ message: { chat: { id: 42, type: 'private' }, from: { language_code }, text } });
  const event = (body: string, headerName = 'x-telegram-bot-api-secret-token') => ({
    httpMethod: 'POST', headers: { [headerName]: secret }, body,
  });

  it('rejects non-POST and unauthorized requests without calling Telegram', async () => {
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', secret);
    expect((await handler({ httpMethod: 'GET' })).statusCode).toBe(405);
    expect((await handler({ ...event('{}'), headers: { 'X-Telegram-Bot-Api-Secret-Token': 'wrong' } })).statusCode).toBe(401);
    expect((await handler({ ...event('{}'), headers: {} })).statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns ok without a bot token and ignores non-private updates', async () => {
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', secret); vi.stubEnv('TELEGRAM_BOT_TOKEN', '');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    expect(await handler(event(privateUpdate('/start')))).toMatchObject({ statusCode: 200, body: 'ok' });
    expect(log).toHaveBeenCalledWith('TELEGRAM_BOT_TOKEN is not set');

    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'test-bot-token');
    const group = JSON.stringify({ message: { chat: { id: 42, type: 'group' }, text: '/start' } });
    expect(await handler(event(group))).toMatchObject({ statusCode: 200, body: 'ok' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends a localized private chat reply and returns ok if Telegram fails', async () => {
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', secret); vi.stubEnv('TELEGRAM_BOT_TOKEN', 'test-bot-token'); vi.stubEnv('SITE_URL', 'https://site.example');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 }); vi.stubGlobal('fetch', fetchMock);
    expect(await handler(event(privateUpdate('/Help@aniqxat_bot', 'uz'), 'X-Telegram-Bot-Api-Secret-Token'))).toMatchObject({ statusCode: 200, body: 'ok' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.telegram.org/bottest-bot-token/sendMessage');
    expect(JSON.parse(String(options.body))).toMatchObject({ chat_id: 42, text: expect.stringContaining('Foydalanish'), reply_markup: { inline_keyboard: [[{ text: 'AniqXat ochish', web_app: { url: 'https://site.example' } }]] } });

    fetchMock.mockRejectedValueOnce(new Error('network')); 
    expect(await handler(event(privateUpdate('/start')))).toMatchObject({ statusCode: 200, body: 'ok' });
  });
});
