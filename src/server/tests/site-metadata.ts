import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { runInNewContext } from "node:vm";

const pages = [
  ["index.html", "https://rate-gpt.vercel.app/"],
  ["mandi-prices.html", "https://rate-gpt.vercel.app/mandi-prices.html"],
  ["about.html", "https://rate-gpt.vercel.app/about.html"],
  ["contact.html", "https://rate-gpt.vercel.app/contact.html"],
  ["weather.html", "https://rate-gpt.vercel.app/weather.html"],
  ["privacy.html", "https://rate-gpt.vercel.app/privacy.html"],
  ["terms.html", "https://rate-gpt.vercel.app/terms.html"],
] as const;

let passed = 0;
let failed = 0;

function check(condition: boolean, label: string) {
  if (condition) {
    console.log(`  PASS ${label}`);
    passed += 1;
  } else {
    console.error(`  FAIL ${label}`);
    failed += 1;
  }
}

async function simulateServiceWorkerInstall(
  source: string,
  options: { failRequired?: boolean; failOptionalUrl?: string } = {},
) {
  const listeners = new Map<string, (...args: unknown[]) => void>();
  const requiredUrls: string[] = [];
  const addedOptionalUrls: string[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  let skippedWaiting = false;
  let deletedCache = false;

  const cache = {
    addAll: async (urls: string[]) => {
      requiredUrls.push(...urls);
      if (options.failRequired) throw new Error("required precache failed");
    },
    add: async (url: string) => {
      if (url === options.failOptionalUrl) throw new Error("optional precache failed");
      addedOptionalUrls.push(url);
    },
  };
  runInNewContext(source, {
    self: {
      addEventListener: (type: string, listener: (...args: unknown[]) => void) => listeners.set(type, listener),
      skipWaiting: async () => { skippedWaiting = true; },
    },
    caches: {
      open: async () => cache,
      delete: async () => { deletedCache = true; return true; },
    },
    console: {
      warn: (message: unknown, ...details: unknown[]) => warnings.push([message, ...details].map(String).join(" ")),
      error: (message: unknown, ...details: unknown[]) => errors.push([message, ...details].map(String).join(" ")),
    },
  });

  const installListener = listeners.get("install");
  if (!installListener) throw new Error("Service worker did not register its install handler");
  let installPromise: Promise<unknown> | undefined;
  installListener({ waitUntil: (promise: Promise<unknown>) => { installPromise = promise; } });
  if (!installPromise) throw new Error("Service worker install handler did not wait for installation");

  let failure: unknown;
  try {
    await installPromise;
  } catch (error) {
    failure = error;
  }
  return { requiredUrls, addedOptionalUrls, warnings, errors, skippedWaiting, deletedCache, failure };
}

async function simulateServiceWorkerActivation(source: string) {
  const listeners = new Map<string, (...args: unknown[]) => void>();
  const deletedCaches: string[] = [];
  let claimedClients = false;
  runInNewContext(source, {
    self: {
      addEventListener: (type: string, listener: (...args: unknown[]) => void) => listeners.set(type, listener),
      clients: { claim: async () => { claimedClients = true; } },
    },
    caches: {
      keys: async () => ["rate-gpt-shell-v4", "rate-gpt-shell-v5", "unrelated-cache"],
      delete: async (key: string) => { deletedCaches.push(key); return true; },
    },
  });

  const activateListener = listeners.get("activate");
  if (!activateListener) throw new Error("Service worker did not register its activate handler");
  let activationPromise: Promise<unknown> | undefined;
  activateListener({ waitUntil: (promise: Promise<unknown>) => { activationPromise = promise; } });
  if (!activationPromise) throw new Error("Service worker activate handler did not wait for activation");
  await activationPromise;
  return { deletedCaches, claimedClients };
}

async function main() {
  console.log("\nRate-GPT public-site metadata checks");

  const htmlFiles = (await readdir(".")).filter((file) => file.endsWith(".html"));
  for (const file of htmlFiles) {
    const html = await readFile(file, "utf8");
    const localReferences = [...html.matchAll(/(?:href|src)\s*=\s*["']([^"']+)["']/gi)]
      .map((match) => match[1])
      .filter((target) =>
        target &&
        !target.startsWith("#") &&
        !/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(target),
      );
    for (const reference of localReferences) {
      const path = decodeURIComponent(reference.split(/[?#]/, 1)[0]).replace(/^\/+/, "");
      const exists =
        existsSync(resolve(dirname(file), path)) ||
        existsSync(resolve("public", path));
      check(exists, `${file}: internal reference ${reference}`);
    }
  }

  for (const [file, canonical] of pages) {
    const html = await readFile(file, "utf8");
    const escapedCanonical = canonical.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    check(/<html\b[^>]*\blang="(?:en|hi)"/i.test(html), `${file}: document language`);
    check(/<title(?:\s[^>]*)?>[^<]+<\/title>/i.test(html), `${file}: title element`);
    check(/<meta\s+name="description"\s+content="[^"]{30,}"/i.test(html), `${file}: descriptive meta description`);
    check(new RegExp(`<link\\s+rel="canonical"\\s+href="${escapedCanonical}"`).test(html), `${file}: canonical URL`);
    for (const property of ["og:title", "og:description", "og:url", "og:image", "og:site_name"]) {
      check(new RegExp(`<meta\\s+property="${property}"\\s+content="[^"]+"`).test(html), `${file}: ${property}`);
    }
    check(/<meta\s+name="twitter:card"\s+content="summary_large_image"/.test(html), `${file}: Twitter card`);
    check(/<meta\s+name="twitter:image"\s+content="https:\/\//.test(html), `${file}: absolute Twitter image URL`);
    if (file === "index.html") {
      check(html.includes("https://rate-gpt.vercel.app/Images/link-image.png?v=20261122") &&
        html.includes('property="og:image:type" content="image/png"') &&
        html.includes('property="og:image:alt" content="Rate-GPT — Government Mandi Prices"') &&
        html.includes('property="og:image:secure_url"'),
        "homepage restores the existing Rate-GPT social image with explicit crawler metadata and cache refresh");
    }
  }

  const notFound = await readFile("404.html", "utf8");
  check(notFound.includes('<meta name="robots" content="noindex,follow">') &&
    notFound.includes('data-i18n="notFound.title"') &&
    notFound.includes('href="/mandi-prices.html"') &&
    notFound.includes('href="/">'),
    "custom 404 page is noindexed, translated and offers working recovery links");

  const vercelConfig = JSON.parse(await readFile("vercel.json", "utf8")) as {
    buildCommand?: string;
    outputDirectory?: string;
    headers?: Array<{ headers?: Array<{ key?: string; value?: string }> }>;
  };
  check(vercelConfig.buildCommand === "npm run build" && vercelConfig.outputDirectory === "dist",
    "Vercel publishes the Vite build containing the custom 404 page");
  const siteCsp = vercelConfig.headers?.flatMap((entry) => entry.headers ?? [])
    .find((header) => header.key?.toLowerCase() === "content-security-policy")?.value ?? "";
  check(siteCsp.includes("frame-src https://www.youtube-nocookie.com https://www.youtube.com") &&
    siteCsp.includes("frame-ancestors 'none'") &&
    siteCsp.includes("default-src 'self'"),
    "CSP explicitly permits the trusted YouTube embed while keeping the site frame-protected");
  const sourcesFor = (name: string) => siteCsp.split(";")
    .map((directive) => directive.trim().split(/\s+/))
    .find(([directive]) => directive === name)?.slice(1) ?? [];
  const frameSources = sourcesFor("frame-src");
  check([
    "https://www.youtube-nocookie.com",
    "https://www.youtube.com",
    "https://googleads.g.doubleclick.net",
    "https://ep2.adtrafficquality.google",
    "https://www.google.com",
  ].every((source) => frameSources.includes(source)) &&
    !frameSources.includes("*") &&
    !frameSources.some((source) => source.startsWith("https://*")),
    "CSP allows only the observed YouTube and exact Google Ads frame origins");
  check(sourcesFor("connect-src").includes("https://pagead2.googlesyndication.com"),
    "CSP permits the observed AdSense ping without broadening other connection sources");
  check(sourcesFor("img-src").includes("https://ep1.adtrafficquality.google"),
    "CSP permits the observed Google Ads traffic-quality image from its exact origin");

  const serviceWorker = await readFile("public/service-worker.js", "utf8");
  const precacheLists = [...serviceWorker.matchAll(
    /const (?:REQUIRED|OPTIONAL)_PRECACHE_URLS = \[([\s\S]*?)\];/g,
  )];
  const precacheUrls = precacheLists.flatMap(([, entries]) =>
    [...entries.matchAll(/["'](\/[^"']+)["']/g)].map(([, url]) => url),
  );
  check(precacheUrls.length === 5 &&
    ["/offline.html", "/offline.css", "/manifest.webmanifest", "/theme-init.js", "/Images/Logo.webp"]
      .every((url) => precacheUrls.includes(url)) &&
    precacheUrls.every((url) => existsSync(resolve("public", ...url.slice(1).split("/")))),
    "every service-worker precache URL maps to a file Vercel publishes at that root path");

  const optionalFailure = await simulateServiceWorkerInstall(serviceWorker, {
    failOptionalUrl: "/manifest.webmanifest",
  });
  check(!optionalFailure.failure &&
    optionalFailure.requiredUrls.includes("/offline.html") &&
    optionalFailure.skippedWaiting &&
    optionalFailure.warnings.some((warning) => warning.includes("/manifest.webmanifest")),
    "an optional precache failure is reported without blocking service-worker installation");
  const requiredFailure = await simulateServiceWorkerInstall(serviceWorker, { failRequired: true });
  check(Boolean(requiredFailure.failure) && requiredFailure.deletedCache && !requiredFailure.skippedWaiting,
    "a required offline-shell failure rejects installation and removes its incomplete cache");
  const activation = await simulateServiceWorkerActivation(serviceWorker);
  check(activation.deletedCaches.length === 1 &&
    activation.deletedCaches[0] === "rate-gpt-shell-v4" &&
    activation.claimedClients,
    "activation deletes the previous Rate-GPT shell cache and claims clients without touching unrelated caches");

  const sitemap = await readFile("sitemap.xml", "utf8");
  const robots = await readFile("robots.txt", "utf8");
  for (const [, canonical] of pages) {
    check(sitemap.includes(`<loc>${canonical}</loc>`), `sitemap includes ${canonical}`);
  }
  check(robots.includes("Sitemap: https://rate-gpt.vercel.app/sitemap.xml"), "robots.txt references the public sitemap");

  const home = await readFile("index.html", "utf8");
  const jsonLd = home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  let schemaValid = false;
  if (jsonLd) {
    try {
      const schema = JSON.parse(jsonLd[1]);
      const graph = Array.isArray(schema["@graph"]) ? schema["@graph"] : [schema];
      const website = graph.find((entry: any) =>
        entry?.["@type"] === "WebSite" &&
        entry?.url === "https://rate-gpt.vercel.app/",
      );
      schemaValid = schema["@context"] === "https://schema.org" && Boolean(website);
    } catch {
      schemaValid = false;
    }
  }
  check(schemaValid, "homepage WebSite JSON-LD parses and contains verified identity fields");

  console.log(`\nSite metadata checks: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("Site metadata checks could not complete:", error);
  process.exitCode = 1;
});
