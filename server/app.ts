import express, { type Request } from 'express';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import multer from 'multer';
import helmet from 'helmet';
import { z } from 'zod';
import { AnalyzeError, analyzeDocument, errorText, type DocumentMime, type Lang } from './analyze.js';

export { aiConfiguration, classifyGeminiError, classifyOpenAIError, isGeminiEndpoint } from './analyze.js';

const MAX_BYTES = 4 * 1024 * 1024;
const langs = z.enum(['ru', 'uz']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 1, parts: 2 },
  fileFilter(_req, file, cb) {
    if (['image/jpeg', 'image/png', 'application/pdf'].includes(file.mimetype)) cb(null, true);
    else cb(new Error('UNSUPPORTED_FILE'));
  },
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
// Express also serves the page on Render, so the policy must allow the Telegram SDK,
// blob: photo previews, and embedding in Telegram Web. frame-ancestors replaces X-Frame-Options.
app.use(helmet({
  frameguard: false,
  crossOriginResourcePolicy: { policy: 'same-site' },
  contentSecurityPolicy: {
    directives: {
      scriptSrc: ["'self'", 'https://telegram.org'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      frameAncestors: ["'self'", 'https://web.telegram.org', 'https://*.telegram.org'],
    },
  },
}));
app.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  next();
});

type WindowEntry = { hits: number; expires: number };
const rateWindows = new Map<string, WindowEntry>();

function ipLimit(req: Request, res: express.Response, next: express.NextFunction) {
  const now = Date.now();
  if (rateWindows.size > 10000) for (const [k, v] of rateWindows) if (v.expires < now) rateWindows.delete(k);
  const key = req.ip ?? 'unknown';
  const current = rateWindows.get(key);
  if (current && current.expires > now && current.hits >= 10) {
    res.status(429).json({ error: errorText('RATE_LIMIT', String(req.query.lang ?? 'ru')) });
    return;
  }
  rateWindows.set(key, current && current.expires > now ? { hits: current.hits + 1, expires: current.expires } : { hits: 1, expires: now + 60_000 });
  next();
}

app.get('/api/health', (_req, res) => res.json({ ok: true, ai: { gatewayKey: Boolean(process.env.NETLIFY_AI_GATEWAY_KEY), gatewayUrl: Boolean(process.env.NETLIFY_AI_GATEWAY_URL), openaiKey: Boolean(process.env.OPENAI_API_KEY), openaiBaseUrl: Boolean(process.env.OPENAI_BASE_URL) } }));

app.post('/api/analyze', ipLimit, (req, res) => {
  const lang: Lang = langs.safeParse(req.query.lang).success ? req.query.lang as Lang : 'ru';
  upload.single('document')(req, res, async err => {
    try {
      if (err) {
        const code = err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE' ? 'FILE' : err.message === 'UNSUPPORTED_FILE' ? 'TYPE' : 'FILE';
        res.status(code === 'TYPE' ? 415 : 400).json({ error: errorText(code, lang) });
        return;
      }
      const f = req.file;
      if (!f) {
        res.status(400).json({ error: errorText('FILE', lang) });
        return;
      }
      if (f.buffer.length > MAX_BYTES) {
        res.status(413).json({ error: errorText('FILE', lang) });
        return;
      }
      res.json(await analyzeDocument(f.buffer, f.mimetype as DocumentMime, lang));
    } catch (error) {
      if (error instanceof AnalyzeError) res.status(error.status).json({ error: error.message });
      else res.status(502).json({ error: errorText('API_FAILURE', lang) });
    } finally {
      if (req.file) req.file.buffer = Buffer.alloc(0);
      delete req.file;
    }
  });
});

app.use('/api', (req, res) => res.status(404).json({ error: req.query.lang === 'uz' ? 'API manzili topilmadi.' : 'Адрес API не найден.' }));


// Render runs this Express server directly, so serve the Vite build as well as the API.
// Keep this after /api routes so API requests never fall through to the SPA.
const distDir = resolve(process.cwd(), 'dist');
app.use(express.static(distDir));
app.get('/{*path}', async (_req, res, next) => {
  try {
    res.type('html').send(await readFile(resolve(distDir, 'index.html'), 'utf8'));
  } catch (error) {
    next(error);
  }
});

export { app };
