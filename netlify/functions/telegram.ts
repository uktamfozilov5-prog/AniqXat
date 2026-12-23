import { timingSafeEqual } from 'node:crypto';
import { AnalyzeError, MAX_PDF_BYTES, analyzeDocument, errorText, type Analysis, type DocumentMime } from '../../server/analyze.js';

type TelegramEvent = {
  httpMethod?: string;
  headers?: Record<string, string | undefined>;
  body?: string | null;
  isBase64Encoded?: boolean;
};

type TelegramResponse = { statusCode: number; headers?: Record<string, string>; body: string };
type Language = 'ru' | 'uz';
type Button = { text: string; web_app: { url: string } };
type Keyboard = { inline_keyboard: Button[][] };
type Reply = { text: string; reply_markup: Keyboard };
type TelegramFile = { file_id?: string; file_size?: number; mime_type?: string };
type Message = {
  message_id?: number;
  chat?: { id?: string | number; type?: string };
  text?: unknown;
  from?: { language_code?: string };
  photo?: TelegramFile[];
  document?: TelegramFile;
};
type Update = { update_id?: number; message?: Message };
type Upload = { fileId: string; mime: DocumentMime; size: number };

const defaultSiteUrl = 'https://aniqxat.netlify.app/';
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const CHAT_LIMIT = 5;
const CHAT_WINDOW_MS = 10 * 60_000;
const seenUpdates = new Map<number, number>();
const chatHits = new Map<string, number[]>();

const copy = {
  ru: {
    open: 'Открыть AniqXat',
    start: 'Сфотографируйте квитанцию или письмо — я объясню простыми словами: что это за документ, сколько платить, до какого срока и что делать дальше.\n\n📸 Пришлите фото или PDF прямо сюда — или нажмите кнопку ниже.',
    help: 'Как пользоваться:\n1. Сфотографируйте документ ровно и целиком, при хорошем свете.\n2. Пришлите фото или PDF (до 2 страниц) в этот чат.\n3. Через несколько секунд придёт объяснение.\n\nМожно также открыть приложение кнопкой ниже.\n\nКоманды:\n/start — начать\n/help — как пользоваться\n/privacy — конфиденциальность\n\nВсегда сверяйте суммы и сроки с оригиналом документа.',
    privacy: 'Документ отправляется на анализ в сервис ИИ и не сохраняется на нашем сервере. Сервис ИИ может обрабатывать данные по своим правилам. Не присылайте документы, которыми не готовы делиться.',
    fallback: 'Пришлите фото или PDF документа — я объясню, что в нём написано. Или нажмите кнопку ниже.',
    reading: '⏳ Читаю документ…',
    tooBig: 'Файл слишком большой. Пришлите фото до 15 МБ или PDF до 4 МБ.',
    unsupported: 'Я понимаю только фото (JPG, PNG) и PDF. Пришлите документ в одном из этих форматов.',
    type: 'Тип документа',
    sender: 'Отправитель',
    amount: 'Сумма',
    deadline: 'Срок',
    explanation: 'Простое объяснение',
    actions: 'Что сделать',
    unreadable: 'Часть текста не удалось прочитать. Сфотографируйте документ при хорошем свете, ровно и целиком.',
    warning: 'Сверьте важные даты и суммы с оригиналом документа.',
  },
  uz: {
    open: 'AniqXat ochish',
    start: 'Kvitansiya yoki xatni suratga oling — oddiy tilda tushuntiraman: bu qanday hujjat, qancha to‘lash kerak, qaysi muddatgacha va nima qilish kerak.\n\n📸 Rasm yoki PDF faylni shu yerga yuboring — yoki quyidagi tugmani bosing.',
    help: 'Foydalanish:\n1. Hujjatni yaxshi yorug‘likda, tekis va to‘liq suratga oling.\n2. Rasm yoki PDF faylni (2 sahifagacha) shu chatga yuboring.\n3. Bir necha soniyada tushuntirish keladi.\n\nIlovani quyidagi tugma orqali ham ochishingiz mumkin.\n\nBuyruqlar:\n/start — boshlash\n/help — foydalanish\n/privacy — maxfiylik\n\nSumma va muddatlarni doim asl hujjat bilan solishtiring.',
    privacy: 'Hujjat tahlil uchun sun’iy intellekt xizmatiga yuboriladi va bizning serverda saqlanmaydi. Xizmat ma’lumotlarni o‘z qoidalari bo‘yicha qayta ishlashi mumkin. Boshqalarga ko‘rsatishni xohlamagan hujjatlarni yubormang.',
    fallback: 'Hujjatning rasmi yoki PDF faylini yuboring — unda nima yozilganini tushuntiraman. Yoki quyidagi tugmani bosing.',
    reading: '⏳ Hujjat o‘qilmoqda…',
    tooBig: 'Fayl juda katta. 15 MB gacha rasm yoki 4 MB gacha PDF yuboring.',
    unsupported: 'Faqat rasm (JPG, PNG) va PDF fayllarni tushunaman. Hujjatni shu formatlardan birida yuboring.',
    type: 'Hujjat turi',
    sender: 'Yuboruvchi',
    amount: 'Summa',
    deadline: 'Muddat',
    explanation: 'Oddiy tushuntirish',
    actions: 'Nima qilish kerak',
    unreadable: 'Matnning bir qismini o‘qib bo‘lmadi. Hujjatni yaxshi yorug‘likda, tekis va to‘liq suratga oling.',
    warning: 'Muhim sana va summalarni asl hujjat bilan tekshiring.',
  },
};

const siteUrl = () => process.env.SITE_URL || defaultSiteUrl;
const keyboard = (language: Language, url = siteUrl()): Keyboard => ({ inline_keyboard: [[{ text: copy[language].open, web_app: { url } }]] });

export function parseCommand(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const firstWord = text.trim().split(/\s+/, 1)[0];
  if (!firstWord?.startsWith('/')) return null;
  return firstWord.slice(1).split('@', 1)[0].toLowerCase() || null;
}

export function buildReply(command: string | null, language: Language, url = siteUrl()): Reply {
  const t = copy[language];
  const text = command === 'start' ? t.start : command === 'help' ? t.help : command === 'privacy' ? t.privacy : t.fallback;
  return { text, reply_markup: keyboard(language, url) };
}

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function formatAnalysis(result: Analysis, language: Language): string {
  const t = copy[language];
  const field = (icon: string, label: string, value: string) => value ? `${icon} <b>${label}:</b> ${escapeHtml(value)}` : '';
  const lines = [
    field('📄', t.type, result.documentType),
    field('🏢', t.sender, result.sender),
    field('💰', t.amount, result.amount),
    field('📅', t.deadline, result.deadline),
  ].filter(Boolean);
  const parts = [lines.join('\n')];
  if (result.explanation) parts.push(`<b>${t.explanation}</b>\n${escapeHtml(result.explanation)}`);
  if (result.actions.length) parts.push(`<b>${t.actions}</b>\n${result.actions.map((a, i) => `${i + 1}. ${escapeHtml(a)}`).join('\n')}`);
  if (!result.readable) parts.push(`⚠️ ${t.unreadable}`);
  parts.push(`<i>${t.warning}</i>`);
  const text = parts.filter(Boolean).join('\n\n');
  return text.length > 4000 ? `${text.slice(0, 3990)}…` : text;
}

export function pickUpload(message: Message): Upload | 'unsupported' | null {
  const photo = message.photo?.length ? message.photo[message.photo.length - 1] : undefined;
  if (photo?.file_id) return { fileId: photo.file_id, mime: 'image/jpeg', size: photo.file_size ?? 0 };
  const doc = message.document;
  if (!doc?.file_id) return null;
  if (doc.mime_type === 'image/jpeg' || doc.mime_type === 'image/png' || doc.mime_type === 'application/pdf') {
    return { fileId: doc.file_id, mime: doc.mime_type, size: doc.file_size ?? 0 };
  }
  return 'unsupported';
}

function getHeader(headers: TelegramEvent['headers'], name: string): string | undefined {
  if (!headers) return undefined;
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : undefined;
}

function matchesSecret(received: string | undefined, expected: string | undefined): boolean {
  if (!received || !expected) return false;
  const receivedBytes = Buffer.from(received, 'utf8');
  const expectedBytes = Buffer.from(expected, 'utf8');
  if (receivedBytes.length !== expectedBytes.length) return false;
  return timingSafeEqual(receivedBytes, expectedBytes);
}

function response(statusCode: number, body: string): TelegramResponse {
  return { statusCode, headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body };
}

function isDuplicate(updateId: number | undefined): boolean {
  if (typeof updateId !== 'number') return false;
  const now = Date.now();
  for (const [id, at] of seenUpdates) if (now - at > 10 * 60_000) seenUpdates.delete(id);
  if (seenUpdates.has(updateId)) return true;
  seenUpdates.set(updateId, now);
  return false;
}

function overChatLimit(chatId: string): boolean {
  const now = Date.now();
  const hits = (chatHits.get(chatId) ?? []).filter(at => now - at < CHAT_WINDOW_MS);
  if (hits.length >= CHAT_LIMIT) {
    chatHits.set(chatId, hits);
    return true;
  }
  hits.push(now);
  chatHits.set(chatId, hits);
  return false;
}

function telegramApi(token: string) {
  return async function call<T = unknown>(method: string, payload: Record<string, unknown>): Promise<T | null> {
    try {
      const result = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!result.ok) {
        console.error(`Telegram ${method} failed:`, result.status);
        return null;
      }
      const data = await result.json().catch(() => null) as { ok?: boolean; result?: T } | null;
      return data?.ok ? data.result ?? null : null;
    } catch {
      console.error(`Telegram ${method} request failed`);
      return null;
    }
  };
}

async function downloadFile(token: string, fileId: string, call: ReturnType<typeof telegramApi>, language: Language): Promise<Buffer> {
  const file = await call<{ file_path?: string }>('getFile', { file_id: fileId });
  if (!file?.file_path) throw new AnalyzeError('FILE', 400, errorText('FILE', language));
  const result = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
  if (!result.ok) throw new AnalyzeError('FILE', 400, errorText('FILE', language));
  return Buffer.from(await result.arrayBuffer());
}

async function explainUpload(token: string, call: ReturnType<typeof telegramApi>, chatId: string | number, message: Message, upload: Upload, language: Language) {
  const t = copy[language];
  const limit = upload.mime === 'application/pdf' ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
  if (upload.size > limit) {
    await call('sendMessage', { chat_id: chatId, text: t.tooBig, reply_to_message_id: message.message_id });
    return;
  }
  if (overChatLimit(String(chatId))) {
    await call('sendMessage', { chat_id: chatId, text: errorText('RATE_LIMIT', language), reply_to_message_id: message.message_id });
    return;
  }
  await call('sendChatAction', { chat_id: chatId, action: 'typing' });
  const status = await call<{ message_id?: number }>('sendMessage', { chat_id: chatId, text: t.reading, reply_to_message_id: message.message_id });
  const deliver = async (text: string, html: boolean) => {
    const payload = { chat_id: chatId, text, reply_markup: keyboard(language), ...(html ? { parse_mode: 'HTML' } : {}) };
    const edited = status?.message_id ? await call('editMessageText', { ...payload, message_id: status.message_id }) : null;
    if (!edited) await call('sendMessage', payload);
  };
  try {
    const buffer = await downloadFile(token, upload.fileId, call, language);
    const result = await analyzeDocument(buffer, upload.mime, language);
    await deliver(formatAnalysis(result, language), true);
  } catch (error) {
    const text = error instanceof AnalyzeError ? error.message : errorText('API_FAILURE', language);
    await deliver(`⚠️ ${text}`, false);
  }
}

export async function handler(event: TelegramEvent): Promise<TelegramResponse> {
  if (event.httpMethod !== 'POST') return response(405, 'Method Not Allowed');

  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const receivedSecret = getHeader(event.headers, 'X-Telegram-Bot-Api-Secret-Token');
  if (!matchesSecret(receivedSecret, secret)) return response(401, 'Unauthorized');

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.error('TELEGRAM_BOT_TOKEN is not set');
    return response(200, 'ok');
  }

  try {
    const rawBody = event.body
      ? event.isBase64Encoded
        ? Buffer.from(event.body, 'base64').toString('utf8')
        : event.body
      : '{}';
    const update = JSON.parse(rawBody) as Update;
    const message = update.message;
    if (message?.chat?.type !== 'private' || message.chat.id === undefined) return response(200, 'ok');
    if (isDuplicate(update.update_id)) return response(200, 'ok');

    const chatId = message.chat.id;
    const language: Language = message.from?.language_code?.toLowerCase().startsWith('uz') ? 'uz' : 'ru';
    const call = telegramApi(token);
    const upload = pickUpload(message);

    if (upload === 'unsupported') {
      await call('sendMessage', { chat_id: chatId, text: copy[language].unsupported, reply_to_message_id: message.message_id });
    } else if (upload) {
      await explainUpload(token, call, chatId, message, upload, language);
    } else {
      await call('sendMessage', { chat_id: chatId, ...buildReply(parseCommand(message.text), language) });
    }
  } catch {
    console.error('Telegram update processing failed');
  }

  return response(200, 'ok');
}
