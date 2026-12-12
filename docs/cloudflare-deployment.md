# Cloudflare deployment

Rate-GPT uses a hybrid deployment:

- Cloudflare Workers serves the Vite-built static website from `dist/`.
- Requests to `/api/*` are forwarded by `cloudflare/worker.ts` to the existing production Express API at `https://rate-gpt.vercel.app`.
- The existing Vercel API remains responsible for OGD/AGMARKNET access and MongoDB history. Keep its server-only variables configured in Vercel; do not copy them into Cloudflare build variables or browser code.

## Build configuration

Cloudflare Workers Builds uses:

- Root directory: `/`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

The root `wrangler.jsonc` declares the Worker entry point, static asset directory and API-first routing. `assets.run_worker_first` routes only `/api` and `/api/*` through the Worker; other requests are served from the built static assets.

## Build variables

The following public variables are required at build time for the optional Weather page and the browser-side contact form:

- `VITE_WEATHERAPI_KEY`
- `VITE_WEB3FORMS_ACCESS_KEY`

They are public browser configuration, not private server credentials. They are configured in Workers Builds for production and previews. Never place `DATA_GOV_API_KEY`, `MONGODB_URI`, `CRON_SECRET`, or other server-only credentials in Vite variables.

## Git submodule

The repository includes a historical snapshot at `Rate-Gpt`. The Git tree contains it as a submodule entry, so `.gitmodules` must declare its repository URL for clone/build systems to initialise it correctly.
