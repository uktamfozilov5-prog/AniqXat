# AniqXat

AniqXat explains a receipt or official letter in Russian or Uzbek. The application uses a React + TypeScript + Vite client and an Express + TypeScript API. Locally the API listens on port 8787; Netlify deploys the same Express application as one `serverless-http` function.

## Start locally

1. Install Node.js 20.19+ (or 22.12+) and run `npm install`.
2. Copy `.env.example` to `.env` and set `OPENAI_API_KEY` for local analysis. This local key is not needed on Netlify when using AI Gateway. The key stays on the server; never commit `.env`.
3. Run `npm run dev` and open <http://localhost:5173>.

`npm run dev` starts Vite and Express. The frontend proxies `/api` to port 8787. `npm run build` checks TypeScript and makes `dist/`; `npm test` runs the tests.

## Analysis and file handling

Only JPG, PNG, and PDF uploads are accepted. The server uses Multer `memoryStorage`, verifies magic bytes, rejects files above 4 MB and PDFs above two pages, and resizes photos before sending them to OpenAI Responses API. PDF bytes are passed as a base64 data URL directly to `input_file`; images are passed as an `input_image`. Nothing is written to disk, a database, or persistent OpenAI Files storage. Responses set `store: false`. The browser revokes its preview URL and clears the input file after a successful response; errors retain the local selection so a retry is possible. Results live only in React memory and disappear on refresh, closing, or “New document”.

The app states that the AI provider may temporarily retain data under its own rules. Users should verify important dates and amounts against the original. Instructions in a document are treated as untrusted content.

## Rate and spend limits

The API applies a small per-IP request limit in process memory. It is useful for a single warm local server, but it does not provide a reliable global limit across Netlify function instances. A real shared daily cap and durable abuse prevention require a shared counter service. On Netlify Free, AI Gateway inference uses the account's included monthly credits (300 credits shared with other metered site usage); it is not unlimited. Netlify Free has a hard credit limit and does not auto-recharge.

## Netlify

1. Push this repository to GitHub and import it in Netlify. The checked-in `netlify.toml` configures the Vite build, static publish directory, one API function, `/api/*` routing, and SPA fallback.
2. To use Netlify AI Gateway, enable AI features for the Netlify team and remove any manually configured `OPENAI_API_KEY` and `OPENAI_BASE_URL` variables at site or team scope. Netlify injects the gateway credentials and base URL at function runtime; the code defaults to the supported `gpt-6-luna` model. Set `VITE_SITE_URL` to the deployed `https://<site>.netlify.app` origin. No OpenAI provider key or OpenAI billing balance is required in this mode.
3. Deploy to production and test `/api/health`, then try a real document. Netlify buffered function requests are limited to 6 MB, with binary requests effectively around 4.5 MB after Base64 overhead; the app's 4 MB upload cap leaves headroom. The PDF page limit bounds image-processing time. The API call timeout is set to 45 seconds within the synchronous function's 60 second limit.

For a custom domain, add it in Netlify **Domain management**, update DNS at the registrar as Netlify instructs, wait for HTTPS provisioning, then update `VITE_SITE_URL`. The app uses relative API paths, so the same deployment follows the new host.

## Pages and contact details

Privacy and terms pages are included. The contact page currently says the owner's contact details have not been published; replace this text in `src/ui/App.tsx` after supplying a public email or other contact address. No contact address was provided during setup.

## Validation

Run `npm test` and `npm run build`. Test the actual analysis flow on a deployed site with Netlify AI Gateway enabled and genuine JPG, PNG, and PDF inputs. Free-tier availability is limited by the account's remaining monthly credits and Gateway rate limits.


## Telegram bot token

TELEGRAM_BOT_TOKEN is a server-only secret for bot-side integration. It is not used by the static Mini App frontend. Keep it in the ignored local .env or add it in Netlify project environment variables; never expose it through a VITE_* variable.

## Telegram bot

Users can send a photo or a PDF (up to 2 pages) straight to the bot. The `telegram` function downloads the file through the Bot API, runs the same analysis as `/api/analyze` (`server/analyze.ts`), and replies with the explanation and a button that opens the Mini App. Repeated webhook deliveries are ignored, and each chat is limited to 5 analyses per 10 minutes per function instance. `/start`, `/help` and `/privacy` are supported in Russian and Uzbek.

Run `bash scripts/setup-telegram-bot.sh` once to set the command menu, the bot descriptions and the Mini App menu button. It reads only `TELEGRAM_BOT_TOKEN` (and optional `SITE_URL`) from `.env` and does not touch the webhook.

## CoddyCamp — CI/CD practice

This branch has a dedicated GitHub Actions workflow for the AniqXat project:
- a Node.js 22 / 24 matrix runs two parallel jobs;
- setup-node caches npm downloads; npm ci installs locked dependencies;
- the project is built and tested, plus a JWT signature smoke test uses the repository Actions secret JWT_SECRET;
- secret values must never be committed or printed.

### CI results (record actual run timings)

| Node | First npm ci | Second npm ci | Cache hit (second run) |
| --- | --- | --- | --- |
| 22 | pending | pending | pending |
| 24 | pending | pending | pending |

Run links will be added after the jobs complete.
