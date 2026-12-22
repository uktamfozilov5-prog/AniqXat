# AniqXat

AniqXat explains a receipt or official letter in Russian or Uzbek. The application uses a React + TypeScript + Vite client and an Express + TypeScript API. Locally the API listens on port 8787; Netlify deploys the same Express application as one `serverless-http` function.

## Start locally

1. Install Node.js 20.19+ (or 22.12+) and run `npm install`.
2. Copy `.env.example` to `.env` and set `OPENAI_API_KEY` on your machine. The key stays on the server; never commit `.env`.
3. Run `npm run dev` and open <http://localhost:5173>.

`npm run dev` starts Vite and Express. The frontend proxies `/api` to port 8787. `npm run build` checks TypeScript and makes `dist/`; `npm test` runs the tests.

## Analysis and file handling

Only JPG, PNG, and PDF uploads are accepted. The server uses Multer `memoryStorage`, verifies magic bytes, rejects files above 4 MB and PDFs above two pages, and resizes photos before sending them to OpenAI Responses API. PDF bytes are passed as a base64 data URL directly to `input_file`; images are passed as an `input_image`. Nothing is written to disk, a database, or persistent OpenAI Files storage. Responses set `store: false`. The browser revokes its preview URL and clears the input file after a successful response; errors retain the local selection so a retry is possible. Results live only in React memory and disappear on refresh, closing, or “New document”.

The app states that the AI provider may temporarily retain data under its own rules. Users should verify important dates and amounts against the original. Instructions in a document are treated as untrusted content.

## Rate and spend limits

The API applies a small per-IP request limit in process memory. It is useful for a single warm local server, but it does not provide a reliable global limit across Netlify function instances. The included daily spend estimator is also per-instance, not durable accounting. Configure a hard spending limit in the OpenAI project. A real shared daily cap and durable abuse prevention require an external atomic counter/rate-limit service (for example, a managed Redis/KV provider) and its credentials; no persistent database or third-party counter is configured here. Do not describe the in-process counters as global protection.

## Netlify

1. Push this repository to GitHub and import it in Netlify. The checked-in `netlify.toml` configures the Vite build, static publish directory, one API function, `/api/*` routing, and SPA fallback.
2. In Netlify site environment variables, set `OPENAI_API_KEY`, `OPENAI_MODEL` (default `gpt-6-luna`), and `VITE_SITE_URL` to the deployed `https://<site>.netlify.app` origin. Do not put the API key in client variables, source control, or chat.
3. Deploy and test `/api/health`, then try a real document only after setting the secret. Netlify buffered function requests are limited to 6 MB, with binary requests effectively around 4.5 MB after Base64 overhead; the app's 4 MB upload cap leaves headroom. The PDF page limit bounds image-processing time. The API call timeout is set to 45 seconds within the synchronous function's 60 second limit.

For a custom domain, add it in Netlify **Domain management**, update DNS at the registrar as Netlify instructs, wait for HTTPS provisioning, then update `SITE_URL`. The app uses relative API paths, so the same deployment follows the new host.

## Pages and contact details

Privacy and terms pages are included. The contact page currently says the owner's contact details have not been published; replace this text in `src/ui/App.tsx` after supplying a public email or other contact address. No contact address was provided during setup.

## Validation

Run `npm test` and `npm run build`. Test the actual analysis flow on a deployed site with a configured API key and with genuine JPG, PNG, and PDF inputs. A successful hosted analysis cannot be claimed until the site and credentials are configured.
