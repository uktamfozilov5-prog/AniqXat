import { timingSafeEqual } from 'node:crypto';

type TelegramEvent = {
  httpMethod?: string;
  headers?: Record<string, string | undefined>;
  body?: string | null;
  isBase64Encoded?: boolean;
};

type TelegramResponse = { statusCode: number; headers?: Record<string, string>; body: string };
type Language = 'ru' | 'uz';
type Reply = {
  text: string;
  reply_markup: { inline_keyboard: [[{ text: string; web_app: { url: string } }]] };
};

const defaultSiteUrl = 'https://aniqxat.netlify.app/';

export function parseCommand(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const firstWord = text.trim().split(/\s+/, 1)[0];
  if (!firstWord?.startsWith('/')) return null;
  return firstWord.slice(1).split('@', 1)[0].toLowerCase() || null;
}

export function buildReply(command: string | null, language: Language, siteUrl = process.env.SITE_URL || defaultSiteUrl): Reply {
  const uz = language === 'uz';
  const buttonText = uz ? 'AniqXat ochish' : 'Открыть AniqXat';
  let text: string;

  if (command === 'start') {
    text = uz
      ? 'Kvitansiya yoki xatni suratga oling — oddiy tilda tushuntiraman: bu qanday hujjat, qancha to‘lash kerak, qaysi muddatgacha va nima qilish kerak.\n\nQuyidagi tugmani bosing.'
      : 'Сфотографируйте квитанцию или письмо — я объясню простыми словами: что это за документ, сколько платить, до какого срока и что делать дальше.\n\nНажмите кнопку ниже.';
  } else if (command === 'help') {
    text = uz
      ? 'Foydalanish:\n1. «AniqXat ochish» tugmasini bosing.\n2. Kvitansiya yoki xatning surati yoki PDF faylini yuklang (PDF 2 sahifagacha).\n3. «Tushuntirish» tugmasini bosing.\n\nSumma va muddatlarni doim asl hujjat bilan solishtiring.'
      : 'Как пользоваться:\n1. Нажмите «Открыть AniqXat».\n2. Загрузите фото или PDF квитанции или письма (PDF до 2 страниц).\n3. Нажмите «Объяснить».\n\nВсегда сверяйте суммы и сроки с оригиналом документа.';
  } else if (command === 'privacy') {
    text = uz
      ? 'Hujjat tahlil uchun sun’iy intellekt xizmatiga (Google Gemini) yuboriladi va bizning serverda saqlanmaydi. Xizmat ma’lumotlarni o‘z qoidalari bo‘yicha qayta ishlashi mumkin. Boshqalarga ko‘rsatishni xohlamagan hujjatlarni yuklamang.'
      : 'Документ отправляется на анализ в сервис ИИ (Google Gemini) и не сохраняется на нашем сервере. Сервис ИИ может обрабатывать данные по своим правилам. Не загружайте документы, которыми не готовы делиться.';
  } else {
    text = uz
      ? 'Hujjatni tahlil qilish uchun quyidagi tugmani bosing va rasm yoki PDF yuklang.'
      : 'Чтобы разобрать документ, нажмите кнопку ниже и загрузите фото или PDF.';
  }

  return {
    text,
    reply_markup: { inline_keyboard: [[{ text: buttonText, web_app: { url: siteUrl } }]] },
  };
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
    const update = JSON.parse(rawBody) as {
      message?: {
        chat?: { id?: string | number; type?: string };
        text?: unknown;
        from?: { language_code?: string };
      };
    };
    const message = update.message;
    if (message?.chat?.type !== 'private' || message.chat.id === undefined) return response(200, 'ok');

    const language: Language = message.from?.language_code?.toLowerCase().startsWith('uz') ? 'uz' : 'ru';
    const reply = buildReply(parseCommand(message.text), language);

    try {
      const result = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: message.chat.id, ...reply }),
      });
      if (!result.ok) console.error('Telegram sendMessage failed:', result.status);
    } catch {
      console.error('Telegram sendMessage request failed');
    }
  } catch {
    console.error('Telegram update processing failed');
  }

  return response(200, 'ok');
}
