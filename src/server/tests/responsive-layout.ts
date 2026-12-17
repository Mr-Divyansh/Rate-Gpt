import { readFile } from "node:fs/promises";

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

async function main() {
  console.log("\nRate-GPT responsive layout regression checks");

  const [home, prices, weather, contact, privacy, terms, about, baseCss, pricesCss, homeCss, homeEditorialCss, weatherCss, globalNavCss, sharedNavbarCss, themeCss, globalNav, mandiScript, weatherScript, onboardingScript, onboardingCss, mandiNavGuideScript, finderTourScript, finderTourCss, mandiNavGuideCss, homePreviewScript, i18n, serviceWorker, themeInit] = await Promise.all([
    readFile("index.html", "utf8"),
    readFile("mandi-prices.html", "utf8"),
    readFile("weather.html", "utf8"),
    readFile("contact.html", "utf8"),
    readFile("privacy.html", "utf8"),
    readFile("terms.html", "utf8"),
    readFile("about.html", "utf8"),
    readFile("style/base.css", "utf8"),
    readFile("style/mandi-prices.css", "utf8"),
    readFile("style/style.css", "utf8"),
    readFile("style/adsense-content.css", "utf8"),
    readFile("style/weather.css", "utf8"),
    readFile("style/global-nav.css", "utf8"),
    readFile("style/shared-navbar.css", "utf8"),
    readFile("style/theme.css", "utf8"),
    readFile("script/global-nav.js", "utf8"),
    readFile("script/mandi-prices.js", "utf8"),
    readFile("script/weather.js", "utf8"),
    readFile("script/onboarding.js", "utf8"),
    readFile("style/onboarding.css", "utf8"),
    readFile("script/mandi-nav-guide.js", "utf8"),
    readFile("script/mandi-finder-guide.js", "utf8"),
    readFile("style/mandi-finder-guide.css", "utf8"),
    readFile("style/mandi-nav-guide.css", "utf8"),
    readFile("script/home-market-preview.js", "utf8"),
    readFile("script/i18n.js", "utf8"),
    readFile("public/service-worker.js", "utf8"),
    readFile("public/theme-init.js", "utf8"),
  ]);

  const [aboutCss, aboutContributionsCss, aboutContributionsScript] = await Promise.all([
    readFile("style/about.css", "utf8"),
    readFile("style/about-contributions.css", "utf8"),
    readFile("script/about-contributions.js", "utf8"),
  ]);
  const contactLegalCss = await readFile("style/contact-legal.css", "utf8");
  const guidesCss = await readFile("style/guides.css", "utf8");
  const guidesHub = await readFile("guides.html", "utf8");
  const viteConfig = await readFile("vite.config.ts", "utf8");
  const [uiFieldGuidePage, uiFieldGuideCss, uiFieldGuideScript] = await Promise.all([
    readFile("ui-field-guide.html", "utf8"),
    readFile("style/ui-field-guide.css", "utf8"),
    readFile("script/ui-field-guide.js", "utf8"),
  ]);
  const contactScript = await readFile("script/contact.js", "utf8");
  const [weatherWorker, immersiveSiteCss] = await Promise.all([
    readFile("cloudflare/weather.ts", "utf8"),
    readFile("style/immersive-site-refresh.css", "utf8"),
  ]);
  const wranglerConfig = await readFile("wrangler.jsonc", "utf8");
  const [notFound, notFoundCss] = await Promise.all([
    readFile("404.html", "utf8"),
    readFile("style/not-found.css", "utf8"),
  ]);
  const flowButtonCss = await readFile("public/flow-button.css", "utf8");
  const footerCss = await readFile("style/footer-redesign.css", "utf8");
  const homeEditorialContainer =
    homeEditorialCss.match(/\.page-home\s+\.home-editorial\s*\{([^}]*)\}/)?.[1] ?? "";
  const { calculateSpotlightGeometry } = await import("../../../script/mandi-nav-guide.js" as string);

  for (const [file, html] of [["index.html", home], ["mandi-prices.html", prices], ["404.html", notFound]] as const) {
    check(/<meta\s+name="viewport"\s+content="width=device-width,\s*initial-scale=1(?:\.0)?"/i.test(html),
      `${file}: responsive viewport metadata`);
    check(/<a class="skip-link" href="#main-content"/.test(html),
      `${file}: keyboard skip navigation`);
  }
  check(notFound.includes("<title>Page not found | Rate-GPT</title>") &&
    notFound.includes('aria-labelledby="notFoundTitle"') &&
    notFound.includes('href="/"') &&
    notFound.includes('href="/mandi-prices.html"'),
    "custom 404 page provides accessible home and mandi recovery links");
  check(/@media \(max-width: 760px\)[\s\S]*?\.not-found\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s.test(notFoundCss) &&
    /@media \(max-width: 420px\)[\s\S]*?\.not-found-actions\s*\{[^}]*flex-direction:\s*column/s.test(notFoundCss) &&
    notFoundCss.includes('html[data-theme="dark"] .not-found-visual') &&
    notFoundCss.includes("@media (prefers-reduced-motion: reduce)"),
    "custom 404 page stacks its content and actions on mobile and supports dark mode");
  check(home.includes('/flow-button.css') &&
    home.includes('class="btn btn-primary flow-button"') &&
    notFound.includes('/flow-button.css') &&
    notFound.includes('class="btn btn-primary flow-button"') &&
    notFound.includes('class="not-found-home flow-button"') &&
    flowButtonCss.includes(".flow-button-surface") &&
    flowButtonCss.includes("@media (prefers-reduced-motion: reduce)"),
    "homepage and 404 actions use the animated FlowButton with reduced-motion support");
  check(/data-async-fonts/.test(home) && !/\sonload=/.test(home) &&
    /link\[data-async-fonts\][\s\S]*?asyncFontStylesheet\.media = "all"/.test(globalNav),
    "homepage font stylesheet avoids a CSP-blocked inline load handler");
  check(["index.html", "mandi-prices.html", "weather.html", "about.html", "contact.html"].every(page =>
    globalNav.includes(`"${page}"`)) &&
    !/decision-tools|farmer-dashboard/.test(globalNav),
    "shared navigation preserves the remaining pages and omits the retired tools");
  check(/\.page-home \.hero\.wrap\s*\{[^}]*width:\s*100%;[^}]*max-width:\s*none;[^}]*padding:\s*clamp\(/s.test(homeCss) &&
    homeCss.includes("background: var(--home-cream);") &&
    homeCss.includes('url("/Images/Golden Hour Countryside Farm Panorama.webp")') &&
    homeCss.includes("overflow: visible;") &&
    homeCss.includes("inset: 0 calc((100vw - 100%) / -2) -140px;") &&
    homeCss.includes("clip-path: ellipse(150% 300% at 50% -200%)") &&
    homeCss.includes("clip-path: ellipse(150% 180% at 50% -80%)") &&
    homeCss.includes("clip-path: ellipse(150% 140% at 50% -40%)"),
    "homepage background extends below the hero without clipping the farmer");
  // The header is filled by global-nav.js; an optional <noscript> block is the no-JavaScript navigation fallback.
  check(/<header class="site-header">\s*(?:<noscript>[\s\S]*?<\/noscript>\s*)?<\/header>/.test(home) &&
    home.includes('/style/shared-navbar.css') &&
    home.includes('/script/global-nav.js') &&
    !/\.page-home\s+\.(?:site-header|header-inner|brand|brand-mark|brand-text|site-nav|header-actions|lang-toggle|menu-toggle)(?:\s|[.:{])/s.test(homeCss),
    "homepage uses the shared navbar without page-specific style overrides");
  check(/@media\s*\(max-width:\s*380px\)[\s\S]*?\.page-home \.hero-actions\s*\{[^}]*flex-direction:\s*column;/s.test(homeCss) &&
    /@media\s*\(max-width:\s*380px\)[\s\S]*?\.page-home \.hero-actions \.btn\s*\{[^}]*width:\s*100%;/s.test(homeCss),
    "homepage hero actions stack cleanly on very narrow screens");
  check(home.includes('/style/adsense-content.css?v=home-editorial-spacing-center-20261202') &&
    home.includes('/style/theme.css?v=home-hero-overlap-20261202') &&
    homeEditorialContainer.includes("max-width: 1220px;") &&
    !/border\s*:|border-radius\s*:|background\s*:|box-shadow\s*:/.test(homeEditorialContainer) &&
    /@media \(min-width: 1101px\)[\s\S]*?\.page-home \.home-editorial\s*\{[^}]*margin-top:\s*clamp\(-36px,[^;]*;[^}]*background:\s*rgba\(248, 248, 239, \.96\);/s.test(homeEditorialCss) &&
    /@media \(min-width: 1101px\)[\s\S]*?\.page-home \.home-editorial \.editorial-heading\s*\{[^}]*margin:\s*0 auto;[^}]*justify-items:\s*center;[^}]*text-align:\s*center;/s.test(homeEditorialCss) &&
    homeEditorialCss.includes(".page-home .home-editorial .editorial-card") &&
    /@media \(max-width: 900px\)[\s\S]*?\.page-home \.home-editorial \.editorial-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s.test(homeEditorialCss) &&
    /@media \(max-width: 900px\)[\s\S]*?\.page-home \.home-editorial \.editorial-note\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s.test(homeEditorialCss) &&
    /@media \(max-width: 620px\)[\s\S]*?\.page-home \.home-editorial \.editorial-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s.test(homeEditorialCss) &&
    themeCss.includes('html[data-theme="dark"] .page-home .home-editorial .editorial-note'),
    "homepage editorial guide overlaps the hero on desktop and stays contained on smaller screens");
  check(prices.includes('/style/adsense-content.css?v=mandi-editorial-polish-v2-20261128') &&
    /\.page-prices \.mandi-editorial\s*\{[^}]*border-radius:\s*28px;[^}]*background:/s.test(homeEditorialCss) &&
    /@media \(max-width: 900px\)[\s\S]*?\.page-prices \.mandi-editorial > \.editorial-grid:not\(\.editorial-grid-two\)\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s.test(homeEditorialCss) &&
    /@media \(max-width: 760px\)[\s\S]*?\.page-prices \.mandi-editorial > \.editorial-grid:not\(\.editorial-grid-two\)\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\);/s.test(homeEditorialCss) &&
    /@media \(max-width: 760px\)[\s\S]*?\.page-prices \.mandi-editorial \.editorial-note\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s.test(homeEditorialCss) &&
    homeEditorialCss.includes('html[data-theme="dark"] .page-prices .mandi-editorial .editorial-note'),
    "Mandi editorial guide uses a contained responsive layout with grouped cards, a source panel and dark-mode styling");
  check([home, prices, weather, about, contact, privacy, terms, notFound].every(html =>
      html.includes('/style/shared-navbar.css?v=shared-header-polish-20261129-v3')) &&
    sharedNavbarCss.includes('body header.site-header') &&
    sharedNavbarCss.includes('width: 100% !important') &&
    sharedNavbarCss.includes('border-radius: 0 !important') &&
    !/body header\.site-header::after\s*\{[^}]*background:/s.test(sharedNavbarCss) &&
    sharedNavbarCss.includes('height: 100dvh !important') &&
    sharedNavbarCss.includes('.site-nav.is-open') &&
    /body header\.site-header \.site-nav a\[aria-current="page"\]\s*\{[^}]*background:\s*#176b49 !important;[^}]*color:\s*#fff !important;/s.test(sharedNavbarCss) &&
    /@media \(max-width: 900px\)[\s\S]*?body header\.site-header \.site-nav\s*\{[^}]*position:\s*fixed !important;[^}]*height:\s*100dvh !important;/s.test(sharedNavbarCss) &&
    /@media \(max-width: 900px\)[\s\S]*?body header\.site-header \.site-nav a\s*\{[^}]*border-radius:\s*13px !important;[^}]*background:\s*rgba\(236, 243, 235, \.48\) !important;/s.test(sharedNavbarCss) &&
    sharedNavbarCss.includes('position: fixed !important') &&
    sharedNavbarCss.includes('html[data-theme="dark"]'),
    "all public pages load one shared full-width navbar with consistent full-height responsive drawer and theme styling");
  check([home, prices, weather, about, contact, privacy, terms, notFound].every(html =>
      html.includes('/style/footer-redesign.css?v=footer-unified-20261129')) &&
    [prices, weather, about, contact, privacy, terms, notFound].every(html =>
      html.includes('/style/theme.css?v=footer-unified-20261129')) &&
    home.includes('/style/theme.css?v=home-hero-overlap-20261202') &&
    globalNav.includes("footer.badgeFarmers") &&
    !globalNav.includes('["footer.exploreCrops", "/mandi-prices.html#cropSearch", "leaf"]') &&
    !globalNav.includes('["footer.tutorial", "/index.html?startWebsiteTutorial=1", "book"]') &&
    globalNav.includes("footer-landscape") &&
    !/type=["']email["']|Subscribe/.test(globalNav) &&
    /\.site-footer \.footer-helpline\s*\{[^}]*border:\s*0;[^}]*border-radius:[^;]+;[^}]*background:[^;]+;/s.test(footerCss) &&
    /\.site-footer \.footer-bottom\s*\{[^}]*border:\s*0;[^}]*border-radius:\s*0;/s.test(footerCss) &&
    !/footer-links-section \.footer-heading::after/.test(footerCss) &&
    /grid-template-columns:\s*minmax\(0,\s*1\.15fr\)[\s\S]*minmax\(300px,\s*1\.05fr\)/.test(footerCss) &&
    /@media \(max-width: 620px\)[\s\S]*?\.site-footer \.footer-nav\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s.test(footerCss) &&
    !/\.page-home\s+\.site-footer\s*\{[^}]*background:/s.test(footerCss + themeCss) &&
    footerCss.includes("@media (max-width: 900px)") &&
    footerCss.includes("@media (max-width: 620px)"),
    "shared footer uses real destinations, premium landscape styling and responsive columns without a fake subscription form");
  check(weather.includes('/style/shared-navbar.css?v=shared-header-polish-20261129-v3') &&
    /body header\.site-header \.brand-mark\s*\{[^}]*width:\s*44px\s*!important;[^}]*height:\s*44px\s*!important;/s.test(sharedNavbarCss) &&
    /@media \(max-width: 900px\)[\s\S]*?body header\.site-header \.brand-mark\s*\{[^}]*width:\s*40px\s*!important;[^}]*height:\s*40px\s*!important;/s.test(sharedNavbarCss),
    "weather navbar loads a visible full-aspect brand logo at desktop and mobile sizes");
  check(/body header\.site-header\s*\{[^}]*backdrop-filter:\s*none !important;[^}]*-webkit-backdrop-filter:\s*none !important;/s.test(sharedNavbarCss) &&
    /\.global-site-header\s*\{[^}]*backdrop-filter:\s*none;[^}]*-webkit-backdrop-filter:\s*none;/s.test(globalNavCss),
    "shared and alternate navbar headers disable backdrop blur across viewports");
  check(themeCss.includes("flex:0 0 auto; width:44px; min-width:44px; min-height:44px") &&
    themeCss.includes("flex:0 0 40px; width:40px; min-width:40px; min-height:40px") &&
    globalNav.includes("syncThemeToggle(button, document.documentElement.dataset.theme || \"light\")") &&
    globalNav.includes('button.setAttribute("aria-pressed", String(dark))') &&
    globalNav.includes('document.visibilityState === "visible"'),
    "theme toggle initializes its icon and accessible state and cannot collapse");
  check([home, prices, weather, contact, privacy, terms, about, notFound].every(html =>
      html.includes('/theme-init.js')) &&
    themeInit.includes('saved === "dark" || saved === "light"') &&
    themeInit.includes(': "light";') &&
    !themeInit.includes('prefers-color-scheme') &&
    globalNav.includes('applyTheme("light", false);') &&
    !globalNav.includes('followSystemTheme'),
    "all pages initialize the saved theme before paint and default to light mode without following the system theme");
  check(!privacy.includes("Find mandi near me") && !privacy.includes("मेरे पास की मंडी खोजें"),
    "privacy copy documents Weather device location only after the Mandi location feature is removed");
  check(contact.includes('name="access_key" value=""') &&
    !contact.includes("%VITE_WEB3FORMS_ACCESS_KEY%") &&
    /<title>Contact Rate-GPT<\/title>/.test(contact),
    "contact form has no unresolved build placeholder and identifies its page in the title");
  check(!prices.includes('id="locateMandi"') && !prices.includes('id="locateResult"') &&
    !mandiScript.includes("findMandiNearMe") && !mandiScript.includes("getBestPosition") &&
    !weatherScript.includes("navigator.geolocation") &&
    weather.includes('id="weatherStateSelect"') &&
    weather.includes('id="weatherDistrictSelect"') &&
    weather.includes('id="weatherMarketSelect"'),
    "the mandi finder has no device-location control while Weather uses state, district and market selectors");
  check(contact.includes("contact-legal.css?v=contact-support-card-20261129") &&
    /page-shell:not\(\.legal-page\) \.page-intro\s*\{[^}]*grid-template-areas:[\s\S]*?"eyebrow copy"[\s\S]*?"title copy"/s.test(contactLegalCss) &&
    /@media\s*\(max-width:\s*760px\)[\s\S]*?\.page-shell:not\(\.legal-page\) \.page-intro\s*\{[^}]*grid-template-areas:\s*"eyebrow"\s*"title"\s*"copy";/s.test(contactLegalCss) &&
    /html\[data-theme="dark"\] \.page-shell:not\(\.legal-page\) \.page-intro > p:last-child\s*\{[^}]*border-left-color:/s.test(themeCss),
    "contact intro gives the summary a clear desktop column and stacks with dark-mode styling on mobile");
  check(contact.includes("contact-legal.css?v=contact-support-card-20261129") &&
    contact.includes("/style/theme.css?v=footer-unified-20261129") &&
    /\.page-shell:not\(\.legal-page\) \.form-card\s*\{[^}]*border-radius:\s*6px 24px 6px 24px;[^}]*background:/s.test(contactLegalCss) &&
    /\.page-shell:not\(\.legal-page\) \.field-hint\s*\{[^}]*border-left:\s*3px solid/s.test(contactLegalCss) &&
    /@media\s*\(max-width:\s*760px\)[\s\S]*?\.page-shell:not\(\.legal-page\) \.submit-button\s*\{\s*width:\s*100%;/s.test(contactLegalCss) &&
    /html\[data-theme="dark"\] \.page-shell:not\(\.legal-page\) \.form-card\s*\{[^}]*background:/s.test(themeCss) &&
    /html\[data-theme="dark"\] \.page-shell:not\(\.legal-page\) \.form-field label\s*\{[^}]*color:\s*#dce9df;/s.test(themeCss) &&
    /html\[data-theme="dark"\] \.page-shell:not\(\.legal-page\) \.field-hint\s*\{[^}]*background:\s*#1b2b20;/s.test(themeCss),
    "contact form card groups fields, clarifies its contact-method hint and strengthens the mobile action");
  check(contact.includes('id="contactMethodHint"') &&
    contact.includes('id="contactMethodError" role="alert"') &&
    contact.includes('aria-describedby="contactMethodHint"') &&
    contact.includes('role="status" aria-live="polite" aria-atomic="true"') &&
    contactScript.includes('field.setAttribute("aria-invalid", "true")') &&
    contactScript.includes('field.setAttribute("aria-describedby", "contactMethodHint contactMethodError")') &&
    contactScript.includes('email?.addEventListener("input"') &&
    contactLegalCss.includes("width: 24px;") &&
    contactLegalCss.includes("height: 24px;"),
    "contact validation is tied to both contact fields, announced as an error, cleared as users type, and has a 24px consent target");
  check(/\.page-shell:not\(\.legal-page\) \.help-card \.helpline-number\s*\{[^}]*background:\s*#f4ce78;[^}]*color:\s*#173c2c;/s.test(contactLegalCss) &&
    /\.page-shell:not\(\.legal-page\) \.help-card \.text-link\s*\{[^}]*border:\s*1px solid[^}]*background:/s.test(contactLegalCss) &&
    /@media\s*\(max-width:\s*760px\)[\s\S]*?\.page-shell:not\(\.legal-page\) \.help-card\s*\{\s*position:\s*static;/s.test(contactLegalCss) &&
    /html\[data-theme="dark"\] \.page-shell:not\(\.legal-page\) \.help-card\s*\{[^}]*linear-gradient\(155deg,\s*#173b29,\s*#10271b\)/s.test(themeCss),
    "farmer support card highlights the helpline, styles official links and preserves compact mobile placement");
  check(/<title>Government Mandi Prices \| Rate-GPT<\/title>|<title>Rate-GPT \| Government Mandi Prices<\/title>/.test(home) &&
    /<title>Mandi Prices \| Rate-GPT<\/title>/.test(prices) &&
    /<title>Privacy Policy \| Rate-GPT<\/title>/.test(privacy) &&
    /<title>Terms &amp; Conditions \| Rate-GPT<\/title>/.test(terms),
    "public pages use descriptive production titles");
  check(/@media \(max-width: 1100px\) and \(min-width: 761px\)[\s\S]*?\.page-home \.hero-farmer\s*\{[^}]*position:\s*relative;[\s\S]*?grid-row:\s*2;/s.test(homeCss) &&
    /@media \(max-width: 760px\)[\s\S]*?\.page-home \.hero-farmer\s*\{[^}]*position:\s*relative;[\s\S]*?grid-row:\s*2;[\s\S]*?opacity:\s*1;/s.test(homeCss),
    "tablet and mobile hero artwork stacks without obscuring copy or the mandi panel");
  const pricesHero = prices.match(/<section class="page-head mandi-intro wrap"[\s\S]*?<\/section>/)?.[0] ?? "";
  check(pricesHero.includes("Government-Reported Market Data") &&
    pricesHero.includes("Mandi Prices") &&
    pricesHero.includes("Latest Reported Data") &&
    pricesHero.includes("Latest Reported Prices") &&
    !pricesHero.includes("Real-Time") &&
    !pricesHero.includes("Live &amp; Updated") &&
    pricesHero.includes("Market Trends") &&
    pricesHero.includes("Better Decisions") &&
    pricesHero.includes("/Images/Farmer%20Overlooking%20a%20Bustling%20Mandi.png") &&
    !pricesHero.includes('href="#stateSelect"') &&
    !pricesHero.includes("mandi-hero-actions") &&
    !/<(?:select|input|textarea)\b/i.test(pricesHero) &&
    prices.includes('id="stateSelect"') &&
    prices.includes('id="districtSelect"') &&
    /@media \(max-width: 900px\)[\s\S]*?\.page-prices \.mandi-intro-visual\s*\{[^}]*position:\s*relative;[\s\S]*?height:/s.test(pricesCss),
    "Mandi hero matches the requested design while preserving selectors below it and stacking its photo responsively");
  check(prices.includes('role="group" aria-labelledby="historyDateLabel"') &&
    prices.includes('id="historyDateLabel"') &&
    prices.includes('data-i18n="results.unit">Price unit') &&
    prices.includes('data-i18n="results.reset">Clear crop filters') &&
    prices.includes('data-i18n="results.previous">Load previous records') &&
    prices.includes('data-i18n="results.more">Show more records') &&
    prices.includes('data-i18n="results.refresh">Refresh prices') &&
    i18n.includes('"history.viewPresent": "Show latest prices"') &&
    i18n.includes('"results.reset": "Clear crop filters"'),
    "Mandi result controls use explicit action labels and the date selector is a named group");
  check(/@media \(max-width: 760px\)[\s\S]*?\.page-prices \.mandi-intro\s*\{[^}]*padding:\s*32px 16px 72px;[\s\S]*?\.page-prices \.mandi-hero-highlights li\s*\{[^}]*font-size:\s*\.72rem;[\s\S]*?\.page-prices \.mandi-intro-visual\s*\{[^}]*height:\s*clamp\(188px, 44vw, 232px\);/s.test(pricesCss),
    "Mandi hero keeps the mobile header compact while enlarging benefit labels and its photo");
  check(serviceWorker.includes('const CACHE_NAME = "rate-gpt-shell-v6"') &&
    serviceWorker.includes('const REQUIRED_PRECACHE_URLS = [') &&
    serviceWorker.includes('const OPTIONAL_PRECACHE_URLS = [') &&
    serviceWorker.includes('await cache.addAll(REQUIRED_PRECACHE_URLS)') &&
    serviceWorker.includes('await cache.add(url)') &&
    !serviceWorker.includes('"/style/base.css"') &&
    !serviceWorker.includes('"/style/offline.css"') &&
    serviceWorker.includes('if (url.pathname.startsWith("/api/")) return;'),
    "service worker uses deployed shell assets, tolerates optional precache failures and bypasses live APIs");
  check(globalNav.includes('navigator.serviceWorker.register("/service-worker.js").catch((error) => {') &&
    globalNav.includes('console.error("Service worker registration failed", error);'),
    "service-worker registration failures remain visible to developers");

  check(/<meta\s+name="viewport"\s+content="width=device-width,\s*initial-scale=1(?:\.0)?"/i.test(weather),
    "weather.html: responsive viewport metadata");
  check(/<a class="skip-link" href="#main-content"/.test(weather),
    "weather.html: keyboard skip navigation");
  check(/id="weatherStateSelect"/.test(weather) && /id="weatherDistrictSelect"/.test(weather) &&
    /id="weatherMarketSelect"/.test(weather) && /id="getSelectedLocationBtn"/.test(weather) &&
    !/id="useMyLocationBtn"/.test(weather) && !/id="useApproxLocationBtn"/.test(weather),
    "weather page exposes cascading state, district and local-market selectors instead of slow GPS actions");
  check(/id="weatherStatus" role="status"/.test(weather) && /id="weatherError" role="alert"/.test(weather),
    "weather page announces loading and error states accessibly");
  check(/weather-location-picker/.test(weatherCss) &&
    /@media\s*\(max-width:\s*650px\)[\s\S]*?\.weather-location-picker\s*\{[^}]*grid-template-columns:\s*1fr/s.test(weatherCss),
    "weather location selectors stack with full-width touch targets on narrow screens");
  check(/@media\s*\(max-width:\s*650px\)[\s\S]*?\.weather-search-control input\s*\{[^}]*padding:\s*0\s+13px/s.test(weatherCss) &&
    /@media\s*\(max-width:\s*650px\)[\s\S]*?\.weather-search-control\s*>\s*\.btn\s*\{[^}]*position:\s*static;[^}]*width:\s*100%/s.test(weatherCss),
    "weather search input and action use a single-column mobile layout");
  check(/import \{ fetchFilters \} from "\.\/api\.js"/.test(weatherScript) &&
    /stateSelect\.addEventListener\("change"/.test(weatherScript) &&
    /districtSelect\.addEventListener\("change"/.test(weatherScript) &&
    /administrativeSuggestions/.test(weatherScript) &&
    /findPlaces\(query\.trim\(\), controller\.signal, context\)/.test(weatherScript) &&
    !/navigator\.geolocation/.test(weatherScript),
    "weather place search supports typed Indian state suggestions and cascades to directory-backed districts and markets without GPS");

  check(onboardingScript.includes("onboarding-continue") &&
    /class="btn btn-primary onboarding-continue" type="button"/.test(onboardingScript) &&
    onboardingScript.includes('prompt.className = "onboarding-prompt"') &&
    onboardingScript.includes("if (openImmediately)") &&
    onboardingScript.includes('aria-controls="rateGptWelcomeDialog"') &&
    onboardingScript.includes('"Take a quick tour"') &&
    onboardingScript.includes('"You can always find help in the menu."') &&
    /dialog\.addEventListener\("close",[\s\S]*?dialog\.remove\(\)/.test(onboardingScript) &&
    onboardingScript.includes("dialog.showModal();") &&
    !/dialog\.addEventListener\("cancel",\s*event\s*=>\s*event\.preventDefault/.test(onboardingScript) &&
    onboardingCss.includes(".onboarding-prompt") &&
    onboardingCss.includes("@media (prefers-reduced-motion: reduce)"),
    "first-visit onboarding is an optional inline prompt; the accessible dialog opens only on request and can be dismissed");
  const normalizedHome = home.replace(/\s+/g, " ");
  check(normalizedHome.includes("Prices reflect completed mandi sales, not guaranteed buyer offers.") &&
    i18n.includes('"home.fine": "Prices use the unit reported by the government source and reflect completed mandi sales, not guaranteed buyer offers."') &&
    i18n.includes('"home.fine": "भाव सरकारी स्रोत में बताई गई इकाई में हैं और पूरी हो चुकी मंडी बिक्री के रिकॉर्ड हैं, खरीदारों के पक्के ऑफर नहीं।"'),
    "homepage price disclaimer clearly distinguishes completed sales from guaranteed buyer offers");
  check(i18n.includes('"footer.blurb": "Explore the latest government-reported mandi records, compare rates and make informed decisions for your crops."') &&
    i18n.includes('"footer.badgeTrusted": "Government source"') &&
    i18n.includes('"footer.badgeRealtime": "On-demand data"') &&
    i18n.includes('"footer.blurb": "सरकारी स्रोत से मिले नवीनतम दर्ज मंडी भाव देखें, कीमतों की तुलना करें और अपनी फ़सल के लिए सोच-समझकर फैसला लें।"') &&
    globalNav.includes('["footer.badgeTrusted", "info"]') && globalNav.includes('["footer.badgeRealtime", "clock"]'),
    "footer claims match on-demand government records in both languages");
  check(home.includes('/script/mandi-nav-guide.js') &&
    onboardingScript.includes('import { startMandiNavGuide } from "./mandi-nav-guide.js"') &&
    onboardingScript.includes("shouldStartWebsiteGuide = true") &&
    onboardingScript.includes("if (shouldStartWebsiteGuide) startMandiNavGuide()") &&
    onboardingScript.includes("shouldStartWebsiteGuide = false") &&
    mandiNavGuideScript.includes("export function startMandiNavGuide()") &&
    mandiNavGuideScript.includes("Characte_For_RateGPT_Point.webp") &&
    mandiNavGuideScript.includes('pricesLink.classList.add("is-guide-highlighted")') &&
    mandiNavGuideScript.includes('action.href = "mandi-prices.html"') &&
    mandiNavGuideScript.includes("--spot-x") &&
    mandiNavGuideScript.includes("Click the highlighted Mandi prices tab") &&
    mandiNavGuideScript.includes("onLangChange(syncLanguage)") &&
    mandiNavGuideScript.includes("document.body.append(guide)") &&
    mandiNavGuideCss.includes("z-index: 1200;") &&
    mandiNavGuideCss.includes("z-index: 1202;") &&
    mandiNavGuideCss.includes("z-index: 1203;") &&
    mandiNavGuideCss.includes("rgba(9, 22, 15, .68)") &&
    mandiNavGuideCss.includes("ellipse 86px 37px") &&
    !mandiNavGuideScript.includes("mandi-nav-guide__close") &&
    !mandiNavGuideCss.includes("mandi-nav-guide__close") &&
    mandiNavGuideCss.includes("background: #fffdf6") &&
    mandiNavGuideCss.includes("background: #fff") &&
    mandiNavGuideCss.includes("color: #17251c"),
    "Continue launches a dimmed spotlight with a white instruction bubble and pointing farmer; Skip does not");
  check(prices.includes('/style/mandi-finder-guide.css') &&
    prices.includes('/script/mandi-finder-guide.js') &&
    mandiNavGuideScript.includes('mandi-prices.html?startFinderTutorial=1') &&
    mandiNavGuideScript.includes('sessionStorage.setItem("rateGptStartFinderTutorial", "1")') &&
    finderTourScript.includes('sessionStorage.getItem("rateGptStartFinderTutorial") === "1"') &&
    finderTourScript.includes('params.get(TOUR_PARAM) !== "1"') &&
    finderTourScript.includes('function centerTarget(target)') &&
    finderTourScript.includes('target.scrollIntoView({ behavior, block: "center", inline: "nearest" })') &&
    finderTourScript.includes('centerTarget(activeTarget)') &&
    finderTourScript.includes('Choose your state') &&
    finderTourScript.includes('Select your district') &&
    finderTourScript.includes('Pick a mandi') &&
    finderTourScript.includes('Your mandi prices are here') &&
    finderTourScript.includes('if (step === 4) return results;') &&
    !finderTourScript.includes('if (step === 4) return pricesHeading;') &&
    finderTourScript.includes('Characte_For_RateGPT_Namaste.webp') &&
    finderTourScript.includes('Thanks for completing the tour!') &&
    finderTourScript.includes('Need a hand? Your Farmer Assistant is right here.') &&
    finderTourScript.includes('Close tutorial') &&
    finderTourCss.includes('mandi-tour-water') &&
    finderTourCss.includes('pointer-events: auto') &&
    finderTourCss.includes('prefers-reduced-motion: reduce') &&
    finderTourScript.includes('You’re all set!') &&
    finderTourScript.includes('अब मंडी भाव देखना शुरू करें!') &&
    finderTourScript.includes('const stackHeight = farmerHeight + gap + panelHeight;') &&
    finderTourScript.includes('panel.style.maxHeight = Math.max(150, viewportHeight - farmerHeight - gap - 24) + "px";') &&
    finderTourCss.includes('overflow-y: auto;') &&
    finderTourCss.includes('@media (max-height: 620px)'),
    "guided finder tour ends with concise bilingual thank-you copy and a vertically stacked, scroll-safe mobile layout");
  check(finderTourScript.includes("document.documentElement.append(backdrop, panel, farmer)") &&
    finderTourScript.includes("backdrop.remove();") &&
    finderTourCss.includes("--tour-backdrop-layer: 1001;") &&
    finderTourCss.includes("--tour-highlight-layer: 1002;") &&
    finderTourCss.includes("--tour-panel-layer: 1003;") &&
    finderTourCss.includes("--tour-farmer-layer: 1004;") &&
    finderTourCss.includes("z-index: var(--tour-farmer-layer);") &&
    finderTourCss.includes("z-index: var(--tour-highlight-layer) !important;"),
    "tutorial uses a document-root portal with intentional backdrop, highlight, panel and farmer layers");

  check(mandiNavGuideScript.includes("const mobile = viewportWidth <= 720") &&
    mandiNavGuideScript.includes("Math.min(380, viewportWidth - 32)") &&
    mandiNavGuideScript.includes("(viewportWidth - bubbleWidth) / 2") &&
    mandiNavGuideScript.includes("window.visualViewport?.height || window.innerHeight") &&
    mandiNavGuideCss.includes("@media (max-width: 720px)") &&
    mandiNavGuideCss.includes("width: 138px") &&
    mandiNavGuideCss.includes("font-size: .82rem") &&
    mandiNavGuideCss.includes("@media (max-width: 380px)"),
    "mobile spotlight uses a centered compact bubble, smaller action text and scaled farmer");
  check(mandiNavGuideScript.indexOf('pricesLink.classList.add("is-guide-highlighted")') <
      mandiNavGuideScript.indexOf("const rect = pricesLink.getBoundingClientRect()") &&
    mandiNavGuideScript.includes('siteNav?.addEventListener("transitionend", onDrawerTransitionEnd)') &&
    mandiNavGuideScript.includes('event.propertyName === "clip-path"') &&
    mandiNavGuideScript.includes("drawerFallbackTimer = window.setTimeout(schedulePositionGuide, 400)") &&
    mandiNavGuideScript.includes('guide.style.setProperty("--spot-rx", geometry.radiusX + "px")') &&
    mandiNavGuideCss.includes("ellipse var(--spot-rx, 150px) var(--spot-ry, 38px)") &&
    mandiNavGuideCss.includes("width: 100%") &&
    mandiNavGuideCss.includes("background: #f1fff6") &&
    mandiNavGuideCss.includes("0 0 0 4px rgba(8, 117, 79, .22)") &&
    mandiNavGuideCss.includes("transform: none") &&
    mandiNavGuideCss.includes('content: "→"') &&
    mandiNavGuideCss.includes(".mandi-nav-guide.is-landscape .mandi-nav-guide__farmer") &&
    mandiNavGuideScript.includes("bubbleViewportHeight - copy.offsetHeight - 104 - 24"),
    "spotlight waits for drawer animation, measures the final row and avoids short-landscape overlap");

  for (const width of [320, 360, 375, 390, 412, 430]) {
    const drawerWidth = Math.min(width * 0.86, 340);
    const rowWidth = drawerWidth - 40;
    const rect = { left: width - drawerWidth + 20, top: 112, width: rowWidth, height: 56 };
    const geometry = calculateSpotlightGeometry(rect, width, 800);
    const left = geometry.centerX - geometry.radiusX;
    const right = geometry.centerX + geometry.radiusX;
    check(Math.abs(geometry.centerX - (rect.left + rect.width / 2)) < 0.001 &&
      Math.abs(geometry.centerY - (rect.top + rect.height / 2)) < 0.001,
      `${width}px: spotlight center matches the measured Mandi Prices row`);
    check(left >= 10 - 0.001 && right <= width - 10 + 0.001,
      `${width}px: spotlight radius stays within viewport gutters`);
    check(geometry.radiusX >= 0 && Math.abs((geometry.centerX - left) - (right - geometry.centerX)) < 0.001,
      `${width}px: mobile spotlight glow is symmetrical`);
  }

  check(!globalNav.includes("function demoMenu()") &&
    !globalNav.includes("demo-menu-trigger") &&
    globalNav.includes("actions.append(languageToggle(), themeToggle(), toggle)") &&
    !globalNav.includes("DEVICE_VISIT_KEY") &&
    !globalNav.includes("showFirstVisitWelcome();") &&
    home.includes('id="startQuickTour"') &&
    home.includes('data-i18n="home.takeTour"') &&
    homePreviewScript.includes('$("startQuickTour")?.addEventListener("click", () => showFirstVisitWelcome({ openImmediately: true }))') &&
    i18n.includes('"home.takeTour": "Take a quick tour"') &&
    i18n.includes('"home.takeTour": "छोटी-सी गाइड देखें"'),
    "onboarding never interrupts first page load and opens only from the accessible homepage quick-tour action");
  check(home.includes('href="style/mandi-nav-guide.css"') &&
    mandiNavGuideCss.includes(".mandi-nav-guide") &&
    onboardingCss.includes(".onboarding-farmer-cta") &&
    onboardingCss.includes("background: #0d7048") &&
    onboardingCss.includes("@media (max-width: 700px)") &&
    onboardingCss.includes("prefers-reduced-motion: reduce") &&
    mandiNavGuideCss.includes(".mandi-nav-guide__action") &&
    mandiNavGuideCss.includes("color: #17251c") &&
    mandiNavGuideCss.includes("background: #fff"),
    "farmer speech bubble and on-demand navigation guide use Rate-GPT green with mobile and reduced-motion support");
  check(home.includes('id="demoTutorialAgain"') &&
    home.includes('data-i18n="demo.viewTutorialAgain"') &&
    home.includes('href="mandi-prices.html"') &&
    home.includes('id="demoVideo"') &&
    home.includes('src="/Demo%20Video.mp4"') &&
    home.includes('controls') &&
    home.includes('preload="metadata"') &&
    home.includes('aria-label="Rate-GPT video walkthrough"') &&
    !home.includes("demo-video-placeholder"),
    "homepage demo dialog embeds the supplied local MP4 walkthrough with native controls");
  check(homePreviewScript.includes('demoVideo?.load()') &&
    homePreviewScript.includes('demoDialog?.addEventListener("close", stopDemoVideo)') &&
    homePreviewScript.includes('demoVideo.pause()') &&
    homePreviewScript.includes('demoVideo.currentTime = 0'),
    "closing the demo dialog pauses and resets the local MP4");
  check(homePreviewScript.includes('import { showFirstVisitWelcome } from "./onboarding.js"') &&
    /\$\("demoTutorialAgain"\)\?\.addEventListener\("click",\s*\(\)\s*=>\s*\{[\s\S]*?demoDialog\.close\(\)[\s\S]*?showFirstVisitWelcome\(\{ openImmediately: true \}\)/.test(homePreviewScript) &&
    !homePreviewScript.includes("DEMO_VIDEO_SRC"),
    "View tutorial again closes the demo dialog and restarts the complete Namaste welcome flow");
  check(i18n.includes('"demo.viewTutorialAgain": "View tutorial again"') &&
    i18n.includes('"demo.viewTutorialAgain": "ट्यूटोरियल फिर से देखें"') &&
    i18n.includes('"demo.exploreLivePrices": "Explore latest prices"') &&
    i18n.includes('"demo.exploreLivePrices": "नवीनतम दर्ज भाव देखें"'),
    "demo dialog actions have English and Hindi translations");
  check(homeCss.includes(".demo-video-placeholder") &&
    homeCss.includes(".demo-tutorial-again") &&
    homeCss.includes("background: transparent") &&
    homeCss.includes("@media (max-width: 620px)"),
    "demo placeholder and transparent tutorial action have responsive styling");

  check(!baseCss.includes(".demo-menu-trigger") &&
    !baseCss.includes(".demo-menu-panel"),
    "unused Demo dropdown styles are removed from the shared header stylesheet");

  check(/\.menu-toggle\s*\{[^}]*display:\s*none/s.test(baseCss), "desktop navigation toggle is hidden by default");
  check(/@media\s*\(max-width:\s*720px\)[\s\S]*?\.menu-toggle\s*\{\s*display:\s*block/s.test(baseCss),
    "mobile navigation exposes its menu toggle");
  check(/\.site-nav\s*\{[\s\S]*?grid-column:\s*auto;\s*grid-row:\s*auto;\s*order:\s*initial;/s.test(baseCss),
    "mobile drawer resets inherited horizontal-nav grid placement");
  check(/\.site-nav\s*\{[\s\S]*?margin:\s*0;/s.test(baseCss),
    "mobile drawer resets inherited negative horizontal margins");
  check(/@media \(max-width: 900px\)[\s\S]*?body header\.site-header \.site-nav\s*\{[^}]*justify-content:\s*flex-start !important;/s.test(sharedNavbarCss),
    "shared mobile drawer aligns links from the top instead of centering them below the header");
  check(/\.site-nav\s*\{[\s\S]*?clip-path:\s*inset\(0 0 0 100%\);[\s\S]*?visibility:\s*hidden;/s.test(baseCss),
    "closed mobile drawer is clipped in place to prevent horizontal overflow");
  check(/\.site-nav\s*\{[^}]*position:\s*fixed;[^}]*top:\s*0;[^}]*right:\s*0;[^}]*bottom:\s*0;[^}]*left:\s*auto;/s.test(baseCss) &&
    /\.site-nav\s*\{[^}]*overflow-x:\s*hidden;[^}]*overflow-y:\s*auto;[^}]*overscroll-behavior:\s*contain;/s.test(baseCss) &&
    baseCss.includes("env(safe-area-inset-top)") &&
    baseCss.includes("env(safe-area-inset-bottom)"),
    "mobile drawer remains viewport-fixed, vertically scrollable and safe-area padded");
  check(/\.site-nav\.is-open\s*\{[^}]*clip-path:\s*inset\(0\);[\s\S]*?visibility:\s*visible;/s.test(baseCss),
    "mobile drawer has an explicit visible state without off-canvas transforms");
  check(/\.nav-backdrop\.is-visible\s*\{[^}]*pointer-events:\s*auto;/s.test(baseCss),
    "mobile drawer backdrop receives pointer input only when visible");


  check(/href="style\/about-contributions\.css(?:\?[^"]*)?"/.test(about) &&
    about.includes('/script/about-contributions.js') &&
    /\.contribution-comparison\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s.test(aboutContributionsCss) &&
    /@media\s*\(max-width:\s*650px\)[\s\S]*?\.contribution-comparison\s*\{[^}]*grid-template-columns:\s*1fr/s.test(aboutContributionsCss) &&
    aboutContributionsScript.includes('bar.animate(') &&
    !aboutContributionsScript.includes('bar.style.width'),
    "About contribution dashboard uses compact comparison tiles, mobile stacking and CSP-safe animated bars");
  check(about.includes('src="/Images/Onwer%20Imgs/Divyansh/D1.jpeg"') &&
    about.includes('alt="Mr. Divyansh, project owner and platform lead of Rate-GPT."') &&
    about.includes('src="/Images/Onwer%20Imgs/Abhya/A1.jpeg"') &&
    about.includes('alt="Abhay Gautam, co-founder of Rate-GPT."') &&
    about.includes('src="/Images/DWebStudioLogo.png"') &&
    about.includes('src="/Images/AbhayWebDev.jpeg"') &&
    about.includes('class="leadership-section wrap"') &&
    about.includes('data-i18n="about.leadership.owner.role">Project Owner &amp; Platform Lead') &&
    about.includes('data-i18n="about.leadership.cofounder.role">Co-Founder') &&
    (about.match(/loading="lazy" decoding="async"/g) ?? []).length >= 4,
    "About page keeps brand logos separate from owner/co-founder portraits with descriptive alt text and deferred loading");
  check(/\.about-visual img\s*\{[^}]*height:\s*auto;[^}]*max-width:\s*100%;/s.test(aboutCss) &&
    /@media\s*\(max-width:\s*760px\)[\s\S]*?\.about-visual img\s*\{[^}]*width:\s*clamp\(/s.test(aboutCss) &&
    /@media\s*\(max-width:\s*480px\)[\s\S]*?\.about-visual img\s*\{[^}]*width:\s*clamp\(/s.test(aboutCss),
    "About hero logo scales on mobile without distorting its aspect ratio");
  check(/\.journey-point\s*\{[^}]*grid-template-columns:\s*54px/s.test(aboutCss) &&
    /\.journey-point-mark\s*\{[^}]*width:\s*50px;[^}]*height:\s*50px;[^}]*padding:\s*8px;/s.test(aboutCss) &&
    /\.story-lead\s*\{[^}]*color:\s*#1f3829;/s.test(aboutCss) &&
    /html\[data-theme="dark"\]\s+\.page-about\s+\.story-lead\s*\{[^}]*color:\s*var\(--ink\);/s.test(aboutCss),
    "About journey number has breathing room and story text contrasts in light and dark themes");
  check(/\.about-data\s*\{[^}]*grid-template-columns:[^;]+;/s.test(aboutCss) &&
    /@media\s*\(max-width:\s*760px\)[\s\S]*?\.about-data\s*\{[^}]*grid-template-columns:\s*1fr;/s.test(aboutCss) &&
    /html\[data-theme="dark"\] \.limits-card\s*\{[^}]*background:/s.test(themeCss),
    "About source and limits cards keep their balanced desktop layout and stack with dark-mode styling on mobile");
  check(/\.steps\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s.test(aboutCss) &&
    /@media\s*\(max-width:\s*760px\)[\s\S]*?\.steps\s*\{[^}]*grid-template-columns:\s*1fr;/s.test(aboutCss) &&
    /html\[data-theme="dark"\] \.step-number\s*\{[^}]*background:/s.test(themeCss) &&
    (about.match(/class="step-arrow" aria-hidden="true">→<\/span>/g) ?? []).length === 3,
    "About process steps use clear numbered cards, responsive stacking and dark-mode styling");
  check(/\.about-journey\s*\{[^}]*border:\s*1px solid/s.test(aboutCss) &&
    /html\[data-theme="dark"\] \.about-journey\s*\{[^}]*background:/s.test(themeCss) &&
    /@media\s*\(max-width:\s*480px\)[\s\S]*?\.journey-point\s*\{[^}]*grid-template-columns:\s*34px minmax\(0,\s*1fr\)/s.test(aboutCss),
    "About journey narrative and milestone cards remain readable in dark mode and on narrow screens");
  check(/\.story-lead\s*\{[^}]*border-left:\s*3px solid[^}]*background:/s.test(aboutCss) &&
    /html\[data-theme="dark"\] \.story-lead\s*\{[^}]*background:[^}]*color:\s*#d6e5d9;/s.test(themeCss) &&
    /@media\s*\(max-width:\s*760px\)[\s\S]*?\.story-content\s*\{[^}]*grid-template-columns:\s*1fr;/s.test(aboutCss),
    "About story uses a highlighted lead, dark-mode contrast and a single-column mobile layout");
  check(/\.about-team\s*\{[^}]*border:\s*1px solid/s.test(aboutCss) &&
    /@media\s*\(max-width:\s*760px\)[\s\S]*?\.team-grid\s*\{\s*grid-template-columns:\s*1fr;/s.test(aboutCss) &&
    /html\[data-theme="dark"\] \.about-team\s*\{[^}]*background:/s.test(themeCss),
    "About team profiles use a responsive panel with matching dark-theme styling");
  check(/\.about-visual img\s*\{[^}]*height:\s*auto;[^}]*aspect-ratio:\s*1\s*\/\s*1;[^}]*object-fit:\s*contain;/s.test(aboutCss),
    "About hero logo preserves its square proportions on every screen");
  check(/\.about-hero\s*\{[^}]*min-height:\s*clamp\(/s.test(aboutCss) &&
    /@media\s*\(max-width:\s*760px\)[\s\S]*?\.about-hero\s*\{[^}]*grid-template-columns:\s*1fr;/s.test(aboutCss) &&
    /html\[data-theme="dark"\] \.about-note\s*\{[^}]*background:/s.test(themeCss),
    "About hero scales its layout, keeps the artwork stacked on mobile and styles its note in dark mode");
  check(/html\[data-theme="dark"\] \.story-lead\s*\{[^}]*color:\s*#d6e5d9;/s.test(themeCss),
    "About story lead remains readable in dark mode");
  check(sharedNavbarCss.includes('inset: 0 0 0 auto !important') &&
    sharedNavbarCss.includes('overflow-y: auto !important') &&
    sharedNavbarCss.includes('overscroll-behavior: contain') &&
    sharedNavbarCss.includes('visibility: hidden !important') &&
    sharedNavbarCss.includes('visibility: visible !important'),
    "tablet and mobile drawer covers the viewport height, scrolls vertically and has explicit closed/open states");

  check(/\.price-table\s*\{[^}]*min-width:\s*760px;/s.test(pricesCss),
    "desktop price table retains a readable minimum width");
  check(/@media\s*\(max-width:\s*820px\)[\s\S]*?\.table-wrap\s*\{\s*display:\s*none;\s*\}[\s\S]*?\.mobile-list\s*\{\s*display:\s*grid;/s.test(pricesCss),
    "small screens switch from wide table to mobile price cards");
  check(prices.includes('style/mandi-prices.css?v=mandi-mobile-finder-cleanup-20261215') &&
    prices.includes('/style/theme.css?v=footer-unified-20261129') &&
    pricesCss.includes("grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr))") &&
    pricesCss.includes("grid-template-columns: minmax(0, 1fr) auto;") &&
    pricesCss.includes("grid-template-columns: 88px minmax(0, 1fr)") &&
    pricesCss.includes("min-height: 312px;") &&
    themeCss.includes("background: linear-gradient(135deg, #20382a, #1a2e22);"),
    "market price cards adapt their column count, prioritize price and keep compact mobile and dark-mode styling");
  check(pricesCss.includes(".page-prices .finder-selects .field:first-child label::before") &&
    pricesCss.includes('.page-prices .finder-panel .chip[aria-pressed="true"]') &&
    pricesCss.includes("html[data-theme=\"dark\"] .page-prices .finder-panel .chip:not([aria-pressed=\"true\"])") &&
    pricesCss.includes(".page-prices .finder-panel .india-browse") &&
    /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.page-prices \.finder-panel \.chip:hover[\s\S]*?transform:\s*none !important;/s.test(pricesCss) &&
    /@media\s*\(max-width:\s*760px\)[\s\S]*?\.page-prices \.finder-panel\s*\{\s*grid-template-columns:\s*1fr;/s.test(pricesCss),
    "mandi finder distinguishes selection steps, pressed states, dark mode, motion preferences and mobile stacking");
  const clearResultsBody = mandiScript.match(/function clearResults\(\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  check(mandiScript.includes("saveLocation(entry)") &&
    mandiScript.includes(": loadLocation()") &&
    /function chooseState\([\s\S]*?persistLocation\(\);[\s\S]*?clearResults\(\);/.test(mandiScript) &&
    /function chooseDistrict\([\s\S]*?persistLocation\(\);[\s\S]*?clearResults\(\);/.test(mandiScript) &&
    !clearResultsBody.includes("history.replaceState"),
    "state, district and mandi selections persist and result clearing does not erase their restorable URL");
  check(/@media\s*\(max-width:\s*640px\)[\s\S]*?\.page-prices \.toolbar\s*\{\s*grid-template-columns:\s*minmax\(0,1fr\);/s.test(pricesCss),
    "mobile filter toolbar uses a single-column layout");
  check(/@media\s*\(max-width:\s*420px\)[\s\S]*?\.page-home \.hero-actions \.btn\s*\{\s*width:\s*100%;/s.test(homeCss),
    "narrow homepage stacks full-width primary actions");
  check(/@media\s*\(prefers-reduced-motion:\s*reduce\)/.test(baseCss) &&
    /@media\s*\(prefers-reduced-motion:\s*reduce\)/.test(homeCss),
    "shared and homepage styles respect reduced-motion preferences");

  check(/setAttribute\("aria-expanded","false"\)/.test(globalNav) &&
    /setAttribute\("aria-controls","primaryNavigation"\)/.test(globalNav),
    "mobile navigation toggle exposes its controlled menu state");
  check(globalNav.includes('["nav.home", "index.html", "home"]') &&
    globalNav.includes('navIcon.className = "site-nav-icon"') &&
    globalNav.includes('label.className = "site-nav-label"') &&
    immersiveSiteCss.includes("body header.site-header .site-nav-icon { display:none; }") &&
    /@media \(max-width:900px\)[\s\S]*?body header\.site-header \.site-nav-icon\s*\{\s*display:grid;/s.test(immersiveSiteCss),
    "navigation includes a Home icon and other mobile-only icons while leaving desktop labels unchanged");
  check(/@media \(max-width: 900px\)[\s\S]*?body header\.site-header \.theme-toggle,[\s\S]*?min-height: 44px !important;[\s\S]*?\.lang-toggle button\s*\{\s*min-width: 36px;[\s\S]*?min-height: 44px;/s.test(sharedNavbarCss) &&
    immersiveSiteCss.includes("translate3d(calc(100% + 20px),0,0) scale(.985)") &&
    immersiveSiteCss.includes("transform:translate3d(0,0,0) scale(1) !important;"),
    "mobile navigation uses minimum touch targets and a right-to-left drawer transition");
  check(/e\.key === "Escape"[\s\S]*?close\(\{ restoreFocus: true \}\)/.test(globalNav),
    "Escape closes the mobile drawer and restores focus to its trigger");
  check(/backdrop\.addEventListener\("click", \(\) => close\(\{ restoreFocus: true \}\)\)/.test(globalNav),
    "backdrop dismissal restores keyboard focus to the menu trigger");
  check(/e\.shiftKey[\s\S]*?last\.focus\(\)[\s\S]*?first\.focus\(\)/.test(globalNav),
    "mobile drawer keeps keyboard focus within navigation while open");

  const priceTableMarkup = prices.match(/<table\s+class="price-table">([\s\S]*?)<\/table>/)?.[1] || "";
  const priceTableColumns = (priceTableMarkup.match(/<th\s+scope="col"/g) || []).length;
  check(priceTableColumns === 5 && /td\.colSpan = 5;/.test(mandiScript),
    "empty, loading and error table messages span the exact five visible price columns");

  check(weather.includes('id="weatherForecast"') &&
    weatherScript.includes('new URL("/api/weather", location.origin)') &&
    weatherWorker.includes("WEATHERAPI_KEY") &&
    weatherWorker.includes("days\", \"3\"") &&
    weatherWorker.includes("OPEN_METEO_URL") &&
    weatherWorker.includes('provider: "WeatherAPI.com"') &&
    weatherWorker.includes('provider: "Open-Meteo"') &&
    weatherWorker.includes('"Cache-Control": "private, no-store"'),
    "weather requests use the secure Worker endpoint, WeatherAPI primary, three-day forecast and private fallback response");
  check(weatherWorker.includes("countryCode = text(place.countryCode, 4).toUpperCase()") &&
    weatherWorker.includes('if (countryCode !== "IN")') &&
    weatherWorker.includes("/api/v1/geo/reverse") &&
    weatherScript.includes('url.searchParams.set("countryCode",countryCode)') &&
    weatherScript.includes(".filter(isIndia)") &&
    !weatherScript.includes("navigator.geolocation"),
    "typed and selected locations stay India-scoped in the browser and are verified before weather by the Worker");
  check(/"traces"\s*:\s*\{\s*"enabled"\s*:\s*true,\s*"head_sampling_rate"\s*:\s*0\s*\}/.test(wranglerConfig),
    "Cloudflare traces remain unsampled so provider query credentials cannot enter URL span attributes");
  check(weather.indexOf('class="weather-art"') < weather.indexOf('id="weatherResult"') &&
    weatherScript.includes('result.closest(".weather-art")?.classList.add("has-weather")') &&
    /@media\s*\(max-width:\s*940px\)[\s\S]*?\.weather-art\.has-weather\s*\{[^}]*grid-area:\s*result/s.test(weatherCss),
    "weather report overlays its image and remains visible on compact layouts");
  check(weather.includes('style/weather.css?v=weather-hero-responsive-location-20261213') &&
    /@media\s*\(max-width:\s*940px\)[\s\S]*?\.weather-art\s*\{[^}]*display:\s*flex;[^}]*grid-area:\s*result;[^}]*aspect-ratio:\s*1\.3\s*\/\s*1;/s.test(weatherCss) &&
    /\.weather-intro h1\s*\{[^}]*max-width:\s*13ch;[^}]*font-size:\s*clamp\(2\.85rem,\s*5\.1vw,\s*4\.6rem\);/s.test(weatherCss),
    "weather hero balances its title and keeps its illustration visible on compact screens");
  check(weather.includes('/style/adsense-content.css?v=weather-editorial-guide-20261129') &&
    /\.weather-editorial\s*\{[^}]*border-radius:\s*28px;[^}]*background:/s.test(homeEditorialCss) &&
    /@media \(max-width: 900px\)[\s\S]*?\.weather-editorial > \.editorial-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s.test(homeEditorialCss) &&
    /@media \(max-width: 760px\)[\s\S]*?\.weather-editorial \.editorial-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s.test(homeEditorialCss) &&
    /html\[data-theme="dark"\] \.weather-editorial \.editorial-note\s*\{[^}]*background:/s.test(homeEditorialCss),
    "weather guide has a contained, responsive editorial layout with a dark-mode advisory panel");
  check(/@media\s*\(max-width:\s*940px\)[\s\S]*?\.weather-art\.has-weather\s*\{[^}]*height:\s*auto;[^}]*aspect-ratio:\s*auto;/s.test(weatherCss) &&
    /@media\s*\(max-width:\s*940px\)[\s\S]*?\.weather-result\s*\{[^}]*aspect-ratio:\s*auto;[^}]*overflow:\s*visible;/s.test(weatherCss),
    "weather result expands naturally on mobile instead of hiding forecasts in a square scroll area");
  check(/<img class="weather-background"/.test(weather) &&
    /\.weather-art\s*>\s*\.weather-background\s*\{/.test(weatherCss) &&
    !/\.weather-art\s+img\s*\{/.test(weatherCss) &&
    weather.includes('id="weatherIcon"') &&
    weatherScript.includes("weatherIcon.src = iconUrl") &&
    weatherWorker.includes("cdn.weatherapi.com") &&
    weatherWorker.includes("wind_dir:") &&
    weatherWorker.includes("sunrise") &&
    weatherWorker.includes("sunset"),
    "weather card displays a safely allowlisted provider icon, wind direction, rain chance and sun times");
  check(/\.weather-forecast\s*\{[^}]*grid-template-columns:\s*repeat\(3/s.test(weatherCss) &&
    /@media\s*\(max-width:\s*650px\)[\s\S]*?\.weather-forecast\s*\{\s*grid-template-columns:\s*1fr;/s.test(weatherCss),
    "three-day forecast cards collapse to a single column on mobile");
  check(i18n.includes('"weather.forecastTitle": "3-day outlook"') &&
    i18n.includes('"weather.forecastTitle": "अगले 3 दिनों का मौसम"') &&
    weatherScript.includes('onLangChange(() =>'),
    "forecast labels and data refresh when the language changes");

  const presentationCss = await readFile("style/presentation-refinement.css", "utf8");
  check(/\.page-home \.hero-farmer\s*\{[^}]*z-index:\s*1;/s.test(presentationCss) &&
    /\.page-home \.board\s*\{[^}]*z-index:\s*4;/s.test(presentationCss),
    "homepage farmer artwork stays behind live-price content and never obscures it");
  check(/\.page-home \.home-editorial \.editorial-card::before\s*\{[^}]*counter\(rg-guide-card\)/s.test(presentationCss) &&
    /\.page-home \.home-editorial \.editorial-card p\s*\{[^}]*line-height:\s*1\.68;/s.test(presentationCss),
    "homepage education cards gain a clear visual sequence and readable supporting copy");
  check(/\.page-home \.board-row \.crop-name strong\s*\{[^}]*text-overflow:\s*ellipsis;/s.test(presentationCss) &&
    /@media \(max-width: 460px\)[\s\S]*?\.page-home #rateBoard \.board-row \.range-labels\s*\{[^}]*gap:\s*4px;[^}]*font-size:\s*\.66rem;/s.test(presentationCss),
    "homepage live-price rows remain scannable on narrow screens without text collisions");

  check(/\.page-home \.board-row\s*\{[^}]*background:\s*#f7fbf7\s*!important;[^}]*color:\s*#173a2b\s*!important;/s.test(presentationCss) &&
    /\.page-home \.board-row \.crop-name small\s*\{[^}]*color:\s*#465b4e\s*!important;/s.test(presentationCss) &&
    /\.page-home \.board-row \.board-modal strong\s*\{[^}]*color:\s*#075b39\s*!important;/s.test(presentationCss),
    "homepage live-price text maintains high contrast on the dark preview panel");
  check(/\.page-home \.hero-copy \.lede\s*\{[^}]*color:\s*#344b3e;/s.test(presentationCss) &&
    /\.page-home \.board-meta\s*\{[^}]*color:\s*#fff\s*!important;/s.test(presentationCss),
    "homepage supporting text and live-preview metadata use pure-white contrast");

  check(/\.page-home #rateBoard\s*\{[^}]*background:linear-gradient\(145deg,#174d38 0%,#123f31 78%\) !important;[^}]*color:#fff !important;/s.test(immersiveSiteCss) &&
    /\.page-home #rateBoard \.board-head h2,[\s\S]*?\.page-home #rateBoard \.board-status\s*\{[^}]*color:#fff !important;/s.test(immersiveSiteCss),
    "homepage Latest across India panel keeps a dark surface with pure-white headings and metadata");

  check(guidesHub.includes('<body class="page-guides">') &&
    /@media \(prefers-reduced-motion: no-preference\)[\s\S]*?\.page-guides \.guide-hub \.page-intro[\s\S]*?animation: rg-guide-enter/s.test(guidesCss) &&
    /\.page-guides \.guide-grid > \.guide-card\s*\{[^}]*animation: rg-guide-enter/s.test(guidesCss) &&
    /\.page-guides \.guide-article \.guide-section,[\s\S]*?animation: rg-guide-enter/s.test(guidesCss) &&
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.page-guides[\s\S]*?animation: none !important;/s.test(guidesCss),
    "farmer guide hub and article sections animate while respecting reduced-motion preferences");

  check(uiFieldGuidePage.includes('<body class="page-ui-field-guide">') &&
    uiFieldGuidePage.includes('href="/style/ui-field-guide.css') &&
    uiFieldGuidePage.includes('src="/script/ui-field-guide.js') &&
    uiFieldGuidePage.includes('href="/guides.html"') &&
    uiFieldGuidePage.includes("pagead2.googlesyndication.com/pagead/js/adsbygoogle.js") &&
    viteConfig.includes('uiFieldGuide: path.resolve(rootDir, "ui-field-guide.html")') &&
    globalNav.includes('.ui-lab [data-en][data-hi]') &&
    globalNav.includes('currentPage === "ui-field-guide"') &&
    uiFieldGuidePage.includes('data-interaction-select="tabs"') &&
    uiFieldGuidePage.includes('data-interaction-select="menu"') &&
    uiFieldGuidePage.includes('data-interaction-select="toggle"') &&
    uiFieldGuidePage.includes('data-interaction-select="button"') &&
    uiFieldGuidePage.includes('data-interaction-select="range"') &&
    uiFieldGuidePage.includes('data-interaction-select="accordion"') &&
    uiFieldGuidePage.includes('data-interaction-select="tooltip"') &&
    uiFieldGuidePage.includes('data-interaction-select="validation"') &&
    uiFieldGuidePage.includes('data-interaction-select="autocomplete"') &&
    uiFieldGuidePage.includes('data-interaction-select="loading"') &&
    uiFieldGuidePage.includes('data-interaction-select="toast"') &&
    uiFieldGuidePage.includes('data-interaction-select="skeleton"') &&
    uiFieldGuidePage.includes('data-interaction-select="progress"') &&
    uiFieldGuidePage.includes('<strong>13</strong>') &&
    uiFieldGuidePage.includes('Illustrative checklist — not visitor analytics.') &&
    uiFieldGuideCss.includes('@media (prefers-reduced-motion: no-preference)') &&
    uiFieldGuideCss.includes('@media (prefers-reduced-motion: reduce)') &&
    uiFieldGuideCss.includes('.ui-pattern-card') &&
    uiFieldGuideScript.includes('aria-checked') &&
    uiFieldGuideScript.includes('event.key === "Escape"') &&
    uiFieldGuideScript.includes('ArrowLeft') &&
    uiFieldGuideScript.includes('onLangChange'),
    "interactive UI field guide includes bilingual live demos, keyboard support and reduced-motion styling");
  check(guidesHub.includes('href="/ui-field-guide.html"') &&
    /href="\/ui-field-guide\.html"/.test((await readFile("scripts/generate-guides.mjs", "utf8"))) &&
    (await readFile("sitemap.xml", "utf8")).includes("https://rategpt.cv/ui-field-guide.html") &&
    (await readFile("public/sitemap.xml", "utf8")).includes("https://rategpt.cv/ui-field-guide.html"),
    "UI field guide is discoverable from the Guides hub, survives guide regeneration and is listed in both sitemaps");

  check(/loadBoard\(\);\s*$/.test(homePreviewScript) &&
    !/requestIdleCallback\(\(\)\s*=>\s*loadBoard/.test(homePreviewScript),
    "homepage live mandi preview starts without an avoidable idle delay");
  check(/const hasComparableHistory = Array\.isArray\(history\) && history\.length >= 2;[\s\S]*?trend\.hidden = !hasComparableHistory;/.test(homePreviewScript),
    "homepage hides the trend panel when no real historical series is available");
  check(home.includes("open the live mandi price explorer") &&
    !home.includes("The video walkthrough will be available here soon."),
    "homepage demo dialog avoids presenting a stale upcoming-video message");

  check(prices.includes('id="historyDatePicker"') &&
    prices.includes('id="historicalViewNote"') &&
    !prices.includes("historyDateChips") &&
    !prices.includes("history-explorer") &&
    !prices.includes("historySearchForm") &&
    !prices.includes('/script/mandi-history.js') &&
    mandiScript.includes("const PAGE_SIZE = 10") &&
    mandiScript.includes("fetchHistoricalPrices(params"),
    "Mandi history uses one main calendar and renders saved prices through the normal ten-record results flow");

  console.log(`
Responsive layout checks: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("Responsive layout checks could not complete:", error);
  process.exitCode = 1;
});
