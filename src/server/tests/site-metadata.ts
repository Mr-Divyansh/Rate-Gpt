import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { runInNewContext } from "node:vm";

const pages = [
  ["index.html", "https://rategpt.cv/"],
  ["mandi-prices.html", "https://rategpt.cv/mandi-prices.html"],
  ["about.html", "https://rategpt.cv/about.html"],
  ["team-divyansh.html", "https://rategpt.cv/team-divyansh.html"],
  ["team-abhay-gautam.html", "https://rategpt.cv/team-abhay-gautam.html"],
  ["contact.html", "https://rategpt.cv/contact.html"],
  ["weather.html", "https://rategpt.cv/weather.html"],
  ["privacy.html", "https://rategpt.cv/privacy.html"],
  ["disclaimer.html", "https://rategpt.cv/disclaimer.html"],
  ["editorial-policy.html", "https://rategpt.cv/editorial-policy.html"],
  ["data-sources.html", "https://rategpt.cv/data-sources.html"],
  ["terms.html", "https://rategpt.cv/terms.html"],
  ["guides.html", "https://rategpt.cv/guides.html"],
  ["guide-reading-mandi-price-reports.html", "https://rategpt.cv/guide-reading-mandi-price-reports.html"],
  ["guide-quintal-kg-tonne-price-conversion.html", "https://rategpt.cv/guide-quintal-kg-tonne-price-conversion.html"],
  ["guide-why-mandi-prices-differ.html", "https://rategpt.cv/guide-why-mandi-prices-differ.html"],
  ["guide-msp-and-mandi-prices.html", "https://rategpt.cv/guide-msp-and-mandi-prices.html"],
  ["guide-reading-weather-before-farm-work.html", "https://rategpt.cv/guide-reading-weather-before-farm-work.html"],
  ["guide-keep-your-own-price-record.html", "https://rategpt.cv/guide-keep-your-own-price-record.html"],
  ["guide-how-rate-gpt-gets-its-data.html", "https://rategpt.cv/guide-how-rate-gpt-gets-its-data.html"],
  ["guide-how-indian-mandi-prices-are-collected.html", "https://rategpt.cv/guide-how-indian-mandi-prices-are-collected.html"],
  ["guide-understanding-mandi-price-fluctuations.html", "https://rategpt.cv/guide-understanding-mandi-price-fluctuations.html"],
  ["guide-reading-historical-price-trends.html", "https://rategpt.cv/guide-reading-historical-price-trends.html"],
  ["guide-understanding-agmarknet-data.html", "https://rategpt.cv/guide-understanding-agmarknet-data.html"],
  ["guide-understanding-market-arrivals-and-data-limits.html", "https://rategpt.cv/guide-understanding-market-arrivals-and-data-limits.html"],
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
      keys: async () => ["rate-gpt-shell-v5", "rate-gpt-shell-v6", "unrelated-cache"],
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
      check(html.includes("https://rategpt.cv/Images/link-image.png?v=20261122") &&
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
  check(sourcesFor("img-src").includes("https://pagead2.googlesyndication.com"),
    "CSP permits the exact AdSense privacy-pixel image host without wildcard origins");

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
    activation.deletedCaches[0] === "rate-gpt-shell-v5" &&
    activation.claimedClients,
    "activation deletes the previous Rate-GPT shell cache and claims clients without touching unrelated caches");

  const sitemap = await readFile("sitemap.xml", "utf8");
  const robots = await readFile("robots.txt", "utf8");
  for (const [, canonical] of pages) {
    check(sitemap.includes(`<loc>${canonical}</loc>`), `sitemap includes ${canonical}`);
  }
  check(robots.includes("Sitemap: https://rategpt.cv/sitemap.xml"), "robots.txt references the public sitemap");

  const home = await readFile("index.html", "utf8");
  const jsonLd = home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  let schemaValid = false;
  let homepageGraph: any[] = [];
  if (jsonLd) {
    try {
      const schema = JSON.parse(jsonLd[1]);
      homepageGraph = Array.isArray(schema["@graph"]) ? schema["@graph"] : [schema];
      const website = homepageGraph.find((entry: any) =>
        entry?.["@type"] === "WebSite" &&
        entry?.url === "https://rategpt.cv/",
      );
      schemaValid = schema["@context"] === "https://schema.org" && Boolean(website);
    } catch {
      schemaValid = false;
      homepageGraph = [];
    }
  }
  check(schemaValid, "homepage WebSite JSON-LD parses and contains verified identity fields");

  const expectedOwnerId = "https://rategpt.cv/about.html#divyansh";
  const expectedFounderId = "https://rategpt.cv/about.html#abhay-gautam";
  const organization = schemaValid
    ? homepageGraph.find((entry: any) => entry?.["@type"] === "Organization" && entry?.["@id"] === "https://rategpt.cv/#organization")
    : null;
  const people = schemaValid ? homepageGraph.filter((entry: any) => entry?.["@type"] === "Person") : [];
  const owner = people.find((entry: any) => entry?.["@id"] === expectedOwnerId);
  const founder = people.find((entry: any) => entry?.["@id"] === expectedFounderId);
  check(organization?.member?.["@id"] === expectedOwnerId && owner?.name === "Mr. Divyansh" && owner?.jobTitle === "Project Owner and Platform Lead",
    "homepage Organization schema identifies Mr. Divyansh as the Rate-GPT project owner");
  check(organization?.founder?.["@id"] === expectedFounderId && founder?.name === "Abhay Gautam" && founder?.jobTitle === "Co-Founder of Rate-GPT",
    "homepage Organization schema identifies Abhay Gautam as Rate-GPT co-founder");
  check(owner?.image === "https://rategpt.cv/Images/Onwer%20Imgs/Divyansh/D1.jpeg" &&
    founder?.image === "https://rategpt.cv/Images/Onwer%20Imgs/Abhya/A1.jpeg",
    "homepage Person schema points to the committed owner and founder portraits");

  const aboutHtml = await readFile("about.html", "utf8");
  check(aboutHtml.includes('src="/Images/Onwer%20Imgs/Divyansh/D1.jpeg"') &&
    aboutHtml.includes('src="/Images/Onwer%20Imgs/Abhya/A1.jpeg"') &&
    aboutHtml.includes('src="/Images/DWebStudioLogo.png"') &&
    aboutHtml.includes('src="/Images/AbhayWebDev.jpeg"') &&
    aboutHtml.includes('class="leadership-section wrap"') &&
    aboutHtml.includes('data-i18n="about.leadership.owner.role">Project Owner &amp; Platform Lead') &&
    aboutHtml.includes('data-i18n="about.leadership.cofounder.role">Co-Founder') &&
    aboutHtml.includes('<h3>Abhay Gautam</h3>'),
    "About page keeps brand logos separate and visibly pairs each portrait with the correct leadership role");
  const translations = await readFile("script/i18n.js", "utf8");
  check(translations.includes('"about.member1.role": "Project Owner & Platform Lead"') &&
    translations.includes('"about.member2.role": "Co-Founder"') &&
    translations.includes('"about.member2.name": "Abhay Gautam"'),
    "English About translations use the official owner and co-founder names");
  check(translations.includes('"about.member1.role": "प्रोजेक्ट ओनर एवं प्लेटफ़ॉर्म प्रमुख"') &&
    translations.includes('"about.member2.role": "सह-संस्थापक"') &&
    translations.includes('"about.member2.name": "अभय गौतम"'),
    "Hindi About translations use the official owner and co-founder names");

  const aboutSchemaMatch = aboutHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  let aboutSchemaValid = false;
  if (aboutSchemaMatch) {
    try {
      const aboutSchema = JSON.parse(aboutSchemaMatch[1]);
      const aboutGraph = aboutSchema["@graph"] ?? [];
      const aboutOrg = aboutGraph.find((entry: any) => entry?.["@type"] === "Organization");
      const aboutFounder = aboutGraph.find((entry: any) => entry?.["@id"] === expectedFounderId);
      const aboutOwner = aboutGraph.find((entry: any) => entry?.["@id"] === expectedOwnerId);
      aboutSchemaValid = aboutSchema["@context"] === "https://schema.org" &&
        aboutOrg?.founder?.["@id"] === expectedFounderId &&
        aboutOrg?.member?.["@id"] === expectedOwnerId &&
        aboutFounder?.name === "Abhay Gautam" && aboutOwner?.name === "Mr. Divyansh";
    } catch {
      aboutSchemaValid = false;
    }
  }
  check(aboutSchemaValid, "About page JSON-LD uses the same owner/founder identity as the homepage");

  const machineReadable = await readFile("llms.txt", "utf8");
  check(machineReadable.includes("Q: Who owns Rate-GPT?\nA: Mr. Divyansh is the project owner and platform lead of Rate-GPT.") &&
    machineReadable.includes("Q: Who is the founder of Rate-GPT?\nA: Abhay Gautam is a co-founder of Rate-GPT.") &&
    machineReadable.includes("https://rategpt.cv/Images/Onwer%20Imgs/Divyansh/D1.jpeg") &&
    machineReadable.includes("https://rategpt.cv/Images/Onwer%20Imgs/Abhya/A1.jpeg"),
    "llms.txt provides explicit ownership/co-founder answers and direct portrait URLs");
  check(sitemap.includes("xmlns:image=\"http://www.google.com/schemas/sitemap-image/1.1\"") &&
    sitemap.includes("https://rategpt.cv/Images/Onwer%20Imgs/Divyansh/D1.jpeg") &&
    sitemap.includes("https://rategpt.cv/Images/Onwer%20Imgs/Abhya/A1.jpeg"),
    "image sitemap lists both public team portraits");

  console.log(`\nSite metadata checks: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("Site metadata checks could not complete:", error);
  process.exitCode = 1;
});
