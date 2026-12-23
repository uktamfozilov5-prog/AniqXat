import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../server/analyze.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../server/analyze.js')>()),
  analyzeDocument: vi.fn(),
}));

import { AnalyzeError, analyzeDocument } from '../server/analyze.js';
import { formatAnalysis, handler, pickUpload } from '../netlify/functions/telegram.js';

const secret = 'test-webhook-secret';
let nextUpdateId = 1000;

const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const event = (message: Record<string, unknown>) => ({
  httpMethod: 'POST',
  headers: { 'x-telegram-bot-api-secret-token': secret },
  body: JSON.stringify({ update_id: nextUpdateId++, message: { message_id: 5, chat: { id: 42, type: 'private' }, from: { language_code: 'ru' }, ...message } }),
});

function telegramMock() {
  return vi.fn(async (url: string) => {
    if (url.includes('/file/bot')) return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
    if (url.endsWith('/getFile')) return json({ ok: true, result: { file_path: 'photos/doc.jpg' } });
    if (url.endsWith('/sendMessage')) return json({ ok: true, result: { message_id: 77 } });
    return json({ ok: true, result: true });
  });
}

const calls = (mock: ReturnType<typeof telegramMock>) => mock.mock.calls.map(([url, init]) => ({
  method: String(url).split('/').pop(),
  body: init && typeof init === 'object' && 'body' in init ? JSON.parse(String((init as RequestInit).body)) : undefined,
}));

const analysis = { documentType: 'Квитанция <ЖКХ>', sender: 'Issiqlik', amount: '184 500 сум', deadline: '10 января', explanation: 'Счёт за отопление.', actions: ['Оплатить', 'Сохранить чек'], readable: true };

beforeEach(() => {
  vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', secret);
  vi.stubEnv('TELEGRAM_BOT_TOKEN', 'test-bot-token');
  vi.stubEnv('SITE_URL', 'https://site.example');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.mocked(analyzeDocument).mockReset();
});

describe('Telegram document uploads', () => {
  it('explains a photo sent to the bot and edits the status message with the result', async () => {
    const fetchMock = telegramMock();
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(analyzeDocument).mockResolvedValue(analysis);

    expect(await handler(event({ photo: [{ file_id: 'small', file_size: 100 }, { file_id: 'large', file_size: 900 }] }))).toMatchObject({ statusCode: 200 });

    const log = calls(fetchMock);
    expect(log.map(c => c.method)).toEqual(['sendChatAction', 'sendMessage', 'getFile', 'doc.jpg', 'editMessageText']);
    expect(log[2].body).toEqual({ file_id: 'large' });
    expect(vi.mocked(analyzeDocument)).toHaveBeenCalledWith(expect.any(Buffer), 'image/jpeg', 'ru');
    expect(log[4].body).toMatchObject({ chat_id: 42, message_id: 77, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: 'Открыть AniqXat', web_app: { url: 'https://site.example' } }]] } });
    expect(log[4].body.text).toContain('Квитанция &lt;ЖКХ&gt;');
    expect(log[4].body.text).toContain('1. Оплатить');
  });

  it('reports analysis errors in the status message', async () => {
    const fetchMock = telegramMock();
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(analyzeDocument).mockRejectedValue(new AnalyzeError('PAGES', 413, 'В PDF можно загрузить не более 2 страниц.'));

    await handler(event({ document: { file_id: 'pdf', file_size: 2000, mime_type: 'application/pdf' } }));

    const edit = calls(fetchMock).find(c => c.method === 'editMessageText');
    expect(edit?.body.text).toBe('⚠️ В PDF можно загрузить не более 2 страниц.');
    expect(edit?.body.parse_mode).toBeUndefined();
  });

  it('rejects unsupported and oversized files without analysis', async () => {
    const fetchMock = telegramMock();
    vi.stubGlobal('fetch', fetchMock);

    await handler(event({ document: { file_id: 'zip', mime_type: 'application/zip' } }));
    await handler(event({ document: { file_id: 'big', file_size: 5 * 1024 * 1024, mime_type: 'application/pdf' } }));

    const texts = calls(fetchMock).map(c => c.body.text);
    expect(texts[0]).toContain('JPG, PNG');
    expect(texts[1]).toContain('слишком большой');
    expect(vi.mocked(analyzeDocument)).not.toHaveBeenCalled();
  });

  it('ignores a repeated delivery of the same update', async () => {
    const fetchMock = telegramMock();
    vi.stubGlobal('fetch', fetchMock);
    const repeated = event({ text: '/help' });

    await handler(repeated);
    await handler(repeated);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('Telegram helpers', () => {
  it('picks the largest photo or a supported document', () => {
    expect(pickUpload({ photo: [{ file_id: 'a' }, { file_id: 'b', file_size: 10 }] })).toEqual({ fileId: 'b', mime: 'image/jpeg', size: 10 });
    expect(pickUpload({ document: { file_id: 'p', mime_type: 'image/png' } })).toEqual({ fileId: 'p', mime: 'image/png', size: 0 });
    expect(pickUpload({ document: { file_id: 'h', mime_type: 'image/heic' } })).toBe('unsupported');
    expect(pickUpload({ text: 'hi' })).toBeNull();
  });

  it('formats an unreadable Uzbek result with a warning', () => {
    const text = formatAnalysis({ ...analysis, readable: false }, 'uz');
    expect(text).toContain('<b>Hujjat turi:</b>');
    expect(text).toContain('o‘qib bo‘lmadi');
    expect(text).toContain('<i>Muhim sana');
  });
});
