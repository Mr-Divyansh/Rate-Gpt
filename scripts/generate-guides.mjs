/**
 * Generates the farmer-guide pages from content/guides.mjs:
 *   guides.html            hub page listing every guide
 *   guide-<slug>.html      one page per guide
 *
 * Run after editing content/guides.mjs:   node scripts/generate-guides.mjs
 * The output is committed, so the normal `npm run build` does not need this step.
 *
 * Pages use the shared header/footer (script/global-nav.js), AdSense
 * snippet, theme bootstrap and metadata conventions as the other pages. English
 * text is the default markup (good for crawlers and no-JS readers); the Hindi
 * translation sits in data-hi and is applied by global-nav.js.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DISCLAIMER, GUIDES, SOURCES, UPDATED, UPDATED_LABEL } from "../content/guides.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://rategpt.cv";
const SOCIAL_IMAGE = `${SITE}/Images/link-image.png`;

const escapeHtml = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Element whose text has an English default and a Hindi translation. */
const bi = (tag, [en, hi], attrs = "") =>
  `<${tag}${attrs ? ` ${attrs}` : ""} data-en="${escapeHtml(en)}" data-hi="${escapeHtml(hi)}">${escapeHtml(en)}</${tag}>`;

const readMinutes = (guide) => {
  const words = [
    ...guide.takeaways.map((item) => item[0]),
    ...guide.sections.flatMap((section) => [
      ...(section.paragraphs ?? []).map((item) => item[0]),
      ...(section.list ?? []).map((item) => item[0]),
    ]),
  ].join(" ").split(/\s+/).length;
  return Math.max(2, Math.round(words / 190));
};

const byslug = new Map(GUIDES.map((guide) => [guide.slug, guide]));
const fileFor = (slug) => `guide-${slug}.html`;
const urlFor = (slug) => `${SITE}/${fileFor(slug)}`;

function head({ title, description, canonical, jsonLd }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8974289498807134" crossorigin="anonymous"></script>
  <link rel="icon" type="image/webp" href="/Images/Logo.webp">
  <link rel="apple-touch-icon" href="/Images/Logo.webp">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="theme-color" content="#f7f7f0">
<script src="/theme-init.js"></script>
  <link rel="manifest" href="/manifest.webmanifest">
    <meta name="description" content="${escapeHtml(description)}">
    <title>${escapeHtml(title)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Anek+Latin:wdth,wght@75..125,400..800&family=Anek+Devanagari:wdth,wght@75..125,400..800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="style/base.css">
    <link rel="stylesheet" href="style/contact-legal.css">
    <link rel="stylesheet" href="style/guides.css">
      <link rel="canonical" href="${canonical}">
    <meta property="og:type" content="${jsonLd.type === "Article" ? "article" : "website"}">
    <meta property="og:site_name" content="Rate-GPT">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${canonical}">
    <meta property="og:image" content="${SOCIAL_IMAGE}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(description)}">
    <meta name="twitter:image" content="${SOCIAL_IMAGE}">
    <script type="application/ld+json">${JSON.stringify(jsonLd.graph, null, 2)}</script>
    <link rel="stylesheet" href="/style/shared-navbar.css?v=shared-header-polish-20261129-v3">
    <link rel="stylesheet" href="/style/theme.css?v=footer-unified-20261129">
  <link rel="stylesheet" href="/style/experience-polish.css?v=20261127">
  <link rel="stylesheet" href="/style/footer-redesign.css?v=footer-unified-20261129">
    <link rel="stylesheet" href="/style/immersive-site-refresh.css?v=20261216-integrated-header-v5">
    <script type="module" src="/script/clarity.js"></script>
</head>
  <body class="page-guides">
    <a class="skip-link" href="#main-content">Skip to main content</a>
    <header class="site-header">
      <noscript>
        <nav class="noscript-nav" aria-label="Main navigation">
          <a href="/">Home</a> · <a href="/mandi-prices.html">Mandi prices</a> · <a href="/weather.html">Weather</a> · <a href="/guides.html">Guides</a> · <a href="/about.html">About</a> · <a href="/contact.html">Contact</a>
        </nav>
      </noscript>
    </header>
`;
}

const foot = `    <footer class="site-footer">
      <noscript>
        <nav class="noscript-nav" aria-label="Footer">
          <a href="/privacy.html">Privacy Policy</a> · <a href="/terms.html">Terms &amp; Conditions</a> · <a href="/contact.html">Contact</a>
        </nav>
      </noscript>
    </footer>
    <script type="module" src="/script/global-nav.js"></script>
  </body>
</html>
`;

const organization = { "@id": `${SITE}/#organization` };

function breadcrumb(items) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, item], index) => ({ "@type": "ListItem", position: index + 1, name, item })),
  };
}

function sourcesBlock(guide) {
  if (!guide.sources?.length) return "";
  const items = guide.sources.map((key) => {
    const source = SOURCES[key];
    return `          <li><a href="${source.url}" rel="noopener noreferrer" target="_blank" data-en="${escapeHtml(source.label[0])}" data-hi="${escapeHtml(source.label[1])}">${escapeHtml(source.label[0])}</a></li>`;
  }).join("\n");
  return `        <section class="guide-sources" aria-labelledby="sources-heading">
          ${bi("h2", ["Official sources and further reading", "आधिकारिक स्रोत और आगे पढ़ने के लिए"], 'id="sources-heading"')}
          <ul>
${items}
          </ul>
        </section>
`;
}

function relatedBlock(guide) {
  const cards = guide.related.map((slug) => {
    const other = byslug.get(slug);
    if (!other) throw new Error(`Unknown related guide "${slug}" in ${guide.slug}`);
    return `          <a class="guide-card" href="/${fileFor(slug)}">
            ${bi("h3", other.title)}
            ${bi("p", other.summary)}
          </a>`;
  }).join("\n");
  return `        <section class="guide-related" aria-labelledby="related-heading">
          ${bi("h2", ["Keep reading", "आगे पढ़ें"], 'id="related-heading"')}
          <div class="guide-grid">
${cards}
          </div>
        </section>
`;
}

function sectionBlock(section, index) {
  const id = `section-${index + 1}`;
  const paragraphs = (section.paragraphs ?? []).map((item) => `          ${bi("p", item)}`).join("\n");
  const list = section.list?.length
    ? `          <ul>\n${section.list.map((item) => `            ${bi("li", item)}`).join("\n")}\n          </ul>`
    : "";
  // Lists read best after the lead paragraph unless the section is list-first.
  const body = section.paragraphs && section.list && section.list.length && section.paragraphs.length
    ? `${list}\n${paragraphs}`
    : `${paragraphs}${paragraphs && list ? "\n" : ""}${list}`;
  return `        <section class="guide-section" aria-labelledby="${id}">
          ${bi("h2", section.heading, `id="${id}"`)}
${body}
        </section>
`;
}

function articlePage(guide) {
  const canonical = urlFor(guide.slug);
  const minutes = readMinutes(guide);
  const title = `${guide.title[0]} | Rate-GPT`;
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${canonical}#article`,
        headline: guide.title[0],
        description: guide.description[0],
        inLanguage: ["en", "hi"],
        datePublished: UPDATED,
        dateModified: UPDATED,
        mainEntityOfPage: canonical,
        image: SOCIAL_IMAGE,
        author: organization,
        publisher: organization,
      },
      breadcrumb([["Home", `${SITE}/`], ["Guides", `${SITE}/guides.html`], [guide.title[0], canonical]]),
    ],
  };

  return `${head({ title, description: guide.description[0], canonical, jsonLd: { type: "Article", graph } })}    <main id="main-content" class="wrap page-shell legal-page guide-page" tabindex="-1">
      <nav class="guide-breadcrumb" aria-label="Breadcrumb">
        <a href="/" data-en="Home" data-hi="होम">Home</a>
        <span aria-hidden="true">/</span>
        <a href="/guides.html" data-en="Guides" data-hi="गाइड">Guides</a>
      </nav>
      <article class="guide-article">
        <header class="guide-header">
          ${bi("p", ["Farmer guide", "किसान गाइड"], 'class="eyebrow"')}
          ${bi("h1", guide.title)}
          <p class="guide-meta">
            ${bi("span", ["By the Rate-GPT team", "Rate-GPT टीम द्वारा"])}
            <span aria-hidden="true">·</span>
            <span><span data-en="Updated" data-hi="अपडेट">Updated</span> <time datetime="${UPDATED}" data-en="${UPDATED_LABEL[0]}" data-hi="${UPDATED_LABEL[1]}">${UPDATED_LABEL[0]}</time></span>
            <span aria-hidden="true">·</span>
            <span><span data-minutes="${minutes}">${minutes}</span> <span data-en="min read" data-hi="मिनट में पढ़ें">min read</span></span>
          </p>
        </header>
        <aside class="guide-takeaways" aria-labelledby="takeaways-heading">
          ${bi("h2", ["Key points", "मुख्य बातें"], 'id="takeaways-heading"')}
          <ul>
${guide.takeaways.map((item) => `            ${bi("li", item)}`).join("\n")}
          </ul>
        </aside>
${guide.sections.map(sectionBlock).join("")}${sourcesBlock(guide)}        <p class="guide-disclaimer" role="note" ${`data-en="${escapeHtml(DISCLAIMER[0])}" data-hi="${escapeHtml(DISCLAIMER[1])}"`}>${escapeHtml(DISCLAIMER[0])}</p>
        <p class="guide-trust-links">
          <a href="/data-sources.html" data-en="Data sources &amp; methodology" data-hi="डेटा स्रोत और पद्धति">Data sources &amp; methodology</a> ·
          <a href="/editorial-policy.html" data-en="Editorial policy" data-hi="संपादकीय नीति">Editorial policy</a> ·
          <a href="/disclaimer.html" data-en="Disclaimer" data-hi="अस्वीकरण">Disclaimer</a>
        </p>
        <div class="guide-cta">
          <a class="btn btn-primary" href="/mandi-prices.html" data-en="Check mandi prices" data-hi="मंडी भाव देखें">Check mandi prices</a>
          <a class="btn btn-secondary" href="/weather.html" data-en="See the weather" data-hi="मौसम देखें">See the weather</a>
        </div>
${relatedBlock(guide)}      </article>
    </main>
${foot}`;
}

function hubPage() {
  const canonical = `${SITE}/guides.html`;
  const description = "Original, plain-language guides for farmers: reading mandi price reports, how prices are collected via AGMARKNET, market fluctuations, historical trends, MSP and data limits.";
  const title = "Farmer Guides: Mandi Prices, Weather and Market Basics | Rate-GPT";
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${canonical}#page`,
        url: canonical,
        name: "Farmer guides",
        description,
        inLanguage: ["en", "hi"],
        isPartOf: { "@id": `${SITE}/#website` },
        hasPart: GUIDES.map((guide) => ({ "@type": "Article", headline: guide.title[0], url: urlFor(guide.slug) })),
      },
      breadcrumb([["Home", `${SITE}/`], ["Guides", canonical]]),
    ],
  };
  const cards = GUIDES.map((guide) => `        <a class="guide-card" href="/${fileFor(guide.slug)}">
          ${bi("h2", guide.title)}
          ${bi("p", guide.summary)}
          <span class="guide-card-meta"><span data-minutes="${readMinutes(guide)}">${readMinutes(guide)}</span> <span data-en="min read" data-hi="मिनट में पढ़ें">min read</span></span>
        </a>`).join("\n");

  return `${head({ title, description, canonical, jsonLd: { type: "CollectionPage", graph } })}    <main id="main-content" class="wrap page-shell legal-page guide-page guide-hub" tabindex="-1">
      <nav class="guide-breadcrumb" aria-label="Breadcrumb">
        <a href="/" data-en="Home" data-hi="होम">Home</a>
        <span aria-hidden="true">/</span>
        <span data-en="Guides" data-hi="गाइड">Guides</span>
      </nav>
      <header class="page-intro">
        ${bi("p", ["Rate-GPT · Guides", "Rate-GPT · गाइड"], 'class="eyebrow"')}
        ${bi("h1", ["Farmer guides", "किसान गाइड"])}
        ${bi("p", ["Original, practical explanations that help you read mandi prices correctly, understand how AGMARKNET data is collected, interpret price swings and compare markets fairly. Written in plain language in English and Hindi, linking to official sources for anything that changes over time.", "मंडी भाव सही पढ़ने, AGMARKNET डेटा संग्रह की प्रक्रिया समझने, उतार-चढ़ाव परखने और मंडियों की निष्पक्ष तुलना करने में मदद करने वाली मौलिक, व्यावहारिक व्याख्याएँ। हर गाइड अंग्रेज़ी और हिंदी में आसान भाषा में लिखी है और बदलती जानकारी के लिए आधिकारिक स्रोतों से जुड़ी है।"])}
      </header>
      <section class="guide-grid" aria-label="All guides">
${cards}
      </section>
      <section class="guide-about" aria-labelledby="about-guides-heading">
        ${bi("h2", ["About these guides", "इन गाइडों के बारे में"], 'id="about-guides-heading"')}
        ${bi("p", ["The guides are written by the Rate-GPT team to explain the information shown on this website. They contain no live prices and make no predictions. Worked examples are labelled as examples and use made-up numbers only to show the method. If you find something unclear or wrong, please tell us through the Contact page.", "ये गाइड Rate-GPT टीम ने इस वेबसाइट पर दिखाई जाने वाली जानकारी को समझाने के लिए लिखी हैं। इनमें कोई लाइव भाव या अनुमान नहीं हैं। उदाहरणों को उदाहरण के रूप में लिखा गया है और उनकी संख्याएँ केवल तरीका दिखाने के लिए गढ़ी गई हैं। कुछ अस्पष्ट या ग़लत लगे तो Contact पेज के ज़रिए हमें बताएँ।"])}
        <p class="guide-trust-links">
          <a href="/data-sources.html" data-en="Data sources &amp; methodology ↗" data-hi="डेटा स्रोत और पद्धति ↗">Data sources &amp; methodology ↗</a> ·
          <a href="/editorial-policy.html" data-en="Editorial policy ↗" data-hi="संपादकीय नीति ↗">Editorial policy ↗</a> ·
          <a href="/disclaimer.html" data-en="Disclaimer ↗" data-hi="अस्वीकरण ↗">Disclaimer ↗</a> ·
          <a href="/about.html" data-en="About Rate-GPT ↗" data-hi="Rate-GPT के बारे में ↗">About Rate-GPT ↗</a>
        </p>
        <p class="guide-disclaimer" role="note" data-en="${escapeHtml(DISCLAIMER[0])}" data-hi="${escapeHtml(DISCLAIMER[1])}">${escapeHtml(DISCLAIMER[0])}</p>
      </section>
      <section class="guide-research" aria-labelledby="research-heading">
        ${bi("p", ["Future research framework", "भविष्य की शोध रूपरेखा"], 'class="eyebrow"')}
        ${bi("h2", ["Field notes &amp; verified observations (not yet populated)", "फ़ील्ड नोट्स और सत्यापित अवलोकन (अभी प्रकाशित नहीं)"], 'id="research-heading"')}
        ${bi("p", ["Rate-GPT does not currently publish first-hand mandi visit notes, farmer interviews or local case studies — and we do not fabricate them. This section documents our standards for any verified field research added in the future:", "Rate-GPT वर्तमान में कोई प्रत्यक्ष मंडी भ्रमण नोट्स, किसान साक्षात्कार या स्थानीय केस स्टडी प्रकाशित नहीं करता — और हम इन्हें काल्पनिक रूप से नहीं गढ़ते। यह अनुभाग भविष्य में जोड़े जाने वाले किसी भी सत्यापित फ़ील्ड शोध के मानक बताता है:"])}
        <ul>
          ${bi("li", ["Every field note must record the exact observation date, mandi location, and whether it represents a single lot or a general market observation.", "हर फ़ील्ड नोट में सटीक अवलोकन तारीख, मंडी का स्थान, और यह स्पष्ट होना चाहिए कि वह एक खेप से जुड़ा है या सामान्य बाज़ार अवलोकन है।"])}
          ${bi("li", ["Any interview or photograph requires documented consent from the participant before publication.", "किसी भी साक्षात्कार या फ़ोटो के प्रकाशन से पहले प्रतिभागी की लिखित या स्पष्ट सहमति आवश्यक है।"])}
          ${bi("li", ["First-hand observations will always be labelled separately from official government OGD/AGMARKNET records and corrected openly through Git history.", "प्रत्यक्ष अवलोकन हमेशा आधिकारिक सरकारी OGD/AGMARKNET रिकॉर्ड से अलग चिह्नित किए जाएँगे और सुधार Git इतिहास में पारदर्शी रहेंगे।"])}
        </ul>
        <p class="guide-trust-links">
          <a href="/contact.html" data-en="Submit a correction or research note ↗" data-hi="सुधार या शोध नोट भेजें ↗">Submit a correction or research note ↗</a> ·
          <a href="/editorial-policy.html" data-en="Read our editorial policy ↗" data-hi="हमारी संपादकीय नीति पढ़ें ↗">Read our editorial policy ↗</a>
        </p>
      </section>
      <a class="guide-feature-callout" href="/ui-field-guide.html">
        <span class="guide-feature-mark" aria-hidden="true">↗</span>
        <span class="guide-feature-copy">
          <span class="guide-feature-kicker" data-en="INTERACTIVE UI FIELD GUIDE" data-hi="इंटरैक्टिव UI फील्ड गाइड">INTERACTIVE UI FIELD GUIDE</span>
          <strong data-en="Explore micro-interactions" data-hi="माइक्रो-इंटरैक्शन देखें">Explore micro-interactions</strong>
          <span data-en="Try tabs, menus, toggles, buttons and sliders with live examples and practical checks." data-hi="टैब, मेनू, टॉगल, बटन और स्लाइडर को लाइव उदाहरणों और आसान टेस्ट के साथ आज़माएँ।">Try tabs, menus, toggles, buttons and sliders with live examples and practical checks.</span>
        </span>
        <span class="guide-feature-action" data-en="Open the lab" data-hi="लैब खोलें">Open the lab</span>
      </a>
    </main>
${foot}`;
}

const outputs = new Map();
outputs.set("guides.html", hubPage());
for (const guide of GUIDES) outputs.set(fileFor(guide.slug), articlePage(guide));
for (const [file, html] of outputs) writeFileSync(resolve(root, file), html);

/* ---- sitemap: keep the guide block between markers in sync ---- */
const START = "  <!-- guides:start -->";
const END = "  <!-- guides:end -->";
const block = [
  START,
  `  <url><loc>${SITE}/guides.html</loc><lastmod>${UPDATED}</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>`,
  ...GUIDES.map((guide) => `  <url><loc>${urlFor(guide.slug)}</loc><lastmod>${UPDATED}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>`),
  END,
].join("\n");
for (const file of ["sitemap.xml", "public/sitemap.xml"]) {
  const path = resolve(root, file);
  let xml = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  if (xml.includes(START)) xml = xml.replace(new RegExp(`${START}[\\s\\S]*?${END}`), block);
  else xml = xml.replace("</urlset>", `${block}\n</urlset>`);
  writeFileSync(path, xml);
}

console.log(`Generated ${outputs.size} pages: ${[...outputs.keys()].join(", ")}`);
