/**
 * Rate GPT — Development Server
 *
 * API app + Vite middleware for HMR. Vite is imported here only.
 * Run with: npm run dev
 */
import { createApiApp } from './server.js';
import { existsSync, readFileSync } from 'node:fs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();
if (existsSync('.env')) {
  const parsedEnv = dotenv.parse(readFileSync('.env'));
  const placeholders = new Set(['', 'MY_DATA_GOV_API_KEY', 'your_data_gov_in_api_key_here']);
  for (const [key, value] of Object.entries(parsedEnv)) {
    const current = process.env[key]?.trim() ?? '';
    if (placeholders.has(current) && value.trim()) {
      process.env[key] = value;
    }
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

const app = createApiApp();

// Redirect previous market-app URLs to the retained mandi price page.
app.use((req, res, next) => {
  if (req.url === '/app' || req.url.startsWith('/app?') || req.url.startsWith('/app/')) {
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    res.redirect(302, '/mandi-prices.html' + qs);
    return;
  }
  if (req.url === '/market-price' || req.url.startsWith('/market-price?') || req.url.startsWith('/market-price/')) {
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    res.redirect(302, '/mandi-prices.html' + qs);
    return;
  }
  next();
});

console.log('[Server] Initializing Vite middleware in development mode...');
const { createServer: createViteServer } = await import('vite');
const vite = await createViteServer({
  server: { middlewareMode: true },
  appType: 'mpa',
});
app.use((req, res, next) => {
  // Mirror the clean-URL aliases handled by the production static-asset layer.
  // Vite's multi-page dev server otherwise treats /about as a missing file,
  // even though /about.html exists and production serves the clean URL.
  const cleanPageAliases: Record<string, string> = {
    '/mandi-prices': '/mandi-prices.html',
    '/weather': '/weather.html',
    '/guides': '/guides.html',
    '/about': '/about.html',
    '/contact': '/contact.html',
    '/data-sources': '/data-sources.html',
    '/disclaimer': '/disclaimer.html',
    '/editorial-policy': '/editorial-policy.html',
  };
  const requestUrl = new URL(req.url, 'http://localhost');
  const cleanAlias = cleanPageAliases[requestUrl.pathname.toLowerCase()];
  if (cleanAlias) {
    req.url = cleanAlias + requestUrl.search;
  }

  const extension = path.extname(req.path).toLowerCase();
  if (
    (req.method !== 'GET' && req.method !== 'HEAD') ||
    req.path === '/api' ||
    req.path.startsWith('/api/') ||
    req.path.startsWith('/@') ||
    req.path.startsWith('/__vite') ||
    (extension && extension !== '.html') ||
    !req.accepts('html')
  ) {
    next();
    return;
  }

  // Use the rewritten URL here, not originalUrl, so the file guard
  // validates the .html target selected by the clean-route alias above.
  const pathname = new URL(req.url, 'http://localhost').pathname;
  let relativePath: string;
  try {
    relativePath = decodeURIComponent(pathname === '/' ? '/index.html' : pathname).replace(/^[/\\]+/, '');
  } catch {
    next();
    return;
  }

  const projectRoot = path.resolve(__dirname);
  const candidates = [
    path.resolve(projectRoot, relativePath),
    path.resolve(projectRoot, 'public', relativePath),
  ];
  const isProjectFile = candidates.some(candidate =>
    (candidate === projectRoot || candidate.startsWith(projectRoot + path.sep)) &&
    existsSync(candidate),
  );
  if (isProjectFile) {
    next();
    return;
  }

  res.status(404).sendFile(path.join(projectRoot, '404.html'));
});
app.use(vite.middlewares);

function wait(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Attempts to listen on the given port, and retries with incremented port
 * if EADDRINUSE is encountered. Returns the actual port the server is listening on.
 */
async function startServerWithRetry(app: any, basePort: number, maxRetries: number = 10) {
  let attempts = 0;
  let currentPort = basePort;

  while (attempts < maxRetries) {
    attempts++;
    try {
      await new Promise<void>((resolve, reject) => {
        const server = app.listen(currentPort, '0.0.0.0', () => {
          resolve();
        });
        server.on('error', (err: any) => {
          if (err.code === 'EADDRINUSE') {
            reject(err);
          } else {
            reject(err);
          }
        });
      });
      // If we get here, the server started successfully
      return currentPort;
    } catch (err: any) {
      if (err.code === 'EADDRINUSE' && attempts < maxRetries) {
        console.log('[Server] Port ' + currentPort + ' is in use, trying port ' + (currentPort + 1));
        currentPort++;
        await wait(100); // Brief delay before retry
      } else {
        console.log('[Server] Error starting server:', err.code || err.name);
        throw err;
      }
    }
  }
  throw new Error('Failed to start server after ' + maxRetries + ' attempts');
}

startServerWithRetry(app, PORT).then((actualPort) => {
  console.log('=========================================');
  console.log(`🌾 Rate GPT Server running on http://localhost:${actualPort}`);
  console.log(`📡 API Endpoints available at http://localhost:${actualPort}/api/v1`);
  console.log(`=========================================`);
}).catch((err) => {
  console.log('[Server] Fatal error starting server:', {
    name: err?.name,
    code: err?.code,
  });
  process.exit(1);
});
