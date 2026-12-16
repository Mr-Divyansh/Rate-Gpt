import { applyI18n, getLang, setLang, onLangChange, t } from "./i18n.js?v=team-profiles-20261216";
import { hydrateIcons, icon } from "./icons.js";
import { showFirstVisitWelcome } from "./onboarding.js";
import { startMandiNavGuide } from "./mandi-nav-guide.js";

const asyncFontStylesheet = document.querySelector('link[data-async-fonts]');
if (asyncFontStylesheet) asyncFontStylesheet.media = "all";

const LOGO_URL = new URL("../Images/Logo.webp", import.meta.url).href;

const LINKS = [
  ["nav.home", "index.html", "home"],
  ["nav.prices", "mandi-prices.html", "chart"],
  ["nav.weather", "weather.html", "bolt"],
  ["nav.guides", "guides.html", "book"],
  ["nav.about", "about.html", "info"],
  ["nav.contact", "contact.html", "mail"],
];

const currentPage = window.location.pathname.split("/").pop()?.toLowerCase() || "index.html";

// Shared Light / Dark theme preference with a smooth circle View Transition.
const THEME_KEY = "rateGptTheme";
const THEME_TRANSITION_DURATION = 750;
let themeTransitionRunning = false;
let activeThemeAnimation = null;

function syncThemeToggle(button, theme) {
  const dark = theme === "dark";
  button.setAttribute("aria-pressed", String(dark));
  button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  button.title = dark ? "Switch to light mode" : "Switch to dark mode";
  button.classList.toggle("is-dark", dark);
  button.innerHTML = `
    <svg class="classic-theme-icon" viewBox="0 0 24 24" aria-hidden="true">
      <g class="classic-sun" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"></circle>
        <path d="M12 1.4v2.4" stroke-width="2"></path>
        <path d="m20.3 3.7-2.5 2.5" stroke-width="2"></path>
        <path d="M22.6 12h-2.4" stroke-width="2"></path>
        <path d="M12 22.6v-2.4" stroke-width="2"></path>
        <path d="M1.4 12h2.4" stroke-width="2"></path>
        <path d="m20.3 20.3-2.5-2.5" stroke-width="2"></path>
        <path d="m3.7 20.3 2.5-2.5" stroke-width="2"></path>
        <path d="m3.7 3.7 2.5 2.5" stroke-width="2"></path>
      </g>
      <path class="classic-moon" d="M20 15.2A8.2 8.2 0 0 1 8.8 4a8.2 8.2 0 1 0 11.2 11.2Z"></path>
    </svg>`;
}

function applyTheme(theme, persist = true) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  document.documentElement.style.colorScheme = next;
  if (persist) {
    try { localStorage.setItem(THEME_KEY, next); } catch { /* storage may be blocked */ }
  }
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute("content", next === "dark" ? "#111a16" : "#f7f7f0");
  document.querySelectorAll("[data-theme-toggle]").forEach(button => syncThemeToggle(button, next));
}

function cleanupThemeTransition(root) {
  themeTransitionRunning = false;
  delete root.dataset.themeTransitionActive;
  activeThemeAnimation?.cancel();
  activeThemeAnimation = null;
}

function themeCircleReveal(button) {
  const rect = button.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const corners = [
    Math.hypot(x, y),
    Math.hypot(window.innerWidth - x, y),
    Math.hypot(x, window.innerHeight - y),
    Math.hypot(window.innerWidth - x, window.innerHeight - y),
  ];
  const finalRadius = Math.ceil(Math.max(...corners)) + 1;
  return [
    { clipPath: `circle(0px at ${x}px ${y}px)` },
    { clipPath: `circle(${finalRadius}px at ${x}px ${y}px)` },
  ];
}

function themeToggle() {
  const button = document.createElement("button");
  button.className = "theme-toggle";
  button.type = "button";
  button.dataset.themeToggle = "";
  button.addEventListener("click", () => {
    const root = document.documentElement;
    if (themeTransitionRunning) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pageIsVisible = document.visibilityState === "visible";
    if (typeof document.startViewTransition !== "function" ||
        !pageIsVisible || reducedMotion) {
      applyTheme(root.dataset.theme === "dark" ? "light" : "dark");
      return;
    }

    themeTransitionRunning = true;
    root.dataset.themeTransitionActive = "true";

    let transition;
    try {
      transition = document.startViewTransition(() => {
        applyTheme(root.dataset.theme === "dark" ? "light" : "dark");
      });
    } catch {
      cleanupThemeTransition(root);
      applyTheme(root.dataset.theme === "dark" ? "light" : "dark");
      return;
    }

    transition?.ready?.then(() => {
      activeThemeAnimation = root.animate(themeCircleReveal(button), {
        duration: THEME_TRANSITION_DURATION,
        easing: "ease-in-out",
        fill: "both",
        pseudoElement: "::view-transition-new(root)",
      });
    }).catch(() => {
      delete root.dataset.themeTransitionActive;
    });

    if (transition?.finished?.finally) {
      transition.finished.finally(() => cleanupThemeTransition(root)).catch(() => {});
    } else {
      cleanupThemeTransition(root);
    }

    window.setTimeout(() => cleanupThemeTransition(root), THEME_TRANSITION_DURATION + 80);
  });
  syncThemeToggle(button, document.documentElement.dataset.theme || "light");
  return button;
}

try {
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (savedTheme === "dark" || savedTheme === "light") {
    applyTheme(savedTheme, false);
  } else {
    applyTheme("light", false);
  }
} catch {
  applyTheme("light", false);
}
function navLink([key, href, iconName]) {
  const a = document.createElement("a");
  a.href = href;
  const mark = document.createElement("span");
  mark.className = "site-nav-icon";
  mark.append(icon(iconName, 20));
  const label = document.createElement("span");
  label.className = "site-nav-label";
  label.dataset.i18n = key;
  a.append(mark, label);
  // Guide articles (guide-*.html) belong to the Guides section.
  if (href === currentPage ||
      (href === "guides.html" && currentPage.startsWith("guide-")) ||
      (href === "about.html" && currentPage.startsWith("team-"))) {
    a.setAttribute("aria-current", "page");
  }
  return a;
}
function brand(className) {
  const a = document.createElement("a");
  a.className = className;
  a.href = "index.html";
  a.setAttribute("aria-label", "Rate-GPT");
  const mark = document.createElement("span");
  mark.className = "brand-mark";
  const img = document.createElement("img");
  img.src = LOGO_URL; img.alt = "Rate-GPT logo"; img.width = 132; img.height = 42; img.decoding = "async";
  mark.append(img);
  const text = document.createElement("span"); text.className = "brand-text";
  const name = document.createElement("strong"); name.textContent = "Rate-GPT";
  const tag = document.createElement("small"); tag.dataset.i18n = "brand.tag";
  text.append(name, tag); a.append(mark, text); return a;
}
function languageToggle() {
  const group = document.createElement("div");
  group.className = "lang-toggle"; group.setAttribute("role", "group");
  group.dataset.i18nAttr = "aria-label:lang.label";
  const indicator = document.createElement("span");
  indicator.className = "lang-toggle-indicator";
  indicator.setAttribute("aria-hidden", "true");
  group.append(indicator);
  for (const [code, label, name] of [["en","EN","English"],["hi","हिं","हिन्दी"]]) {
    const button = document.createElement("button"); button.type = "button"; button.textContent = label;
    button.lang = code; button.setAttribute("aria-label", name); button.dataset.lang = code;
    button.addEventListener("click", () => setLang(code)); group.append(button);
  }
  const sync = () => {
    const lang = getLang();
    group.dataset.activeLang = lang;
    group.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  };
  sync(); onLangChange(sync); return group;
}
function renderHeader(header) {
  header.replaceChildren(); header.classList.add("has-mobile-drawer");
  const inner = document.createElement("div"); inner.className = "header-inner wrap";
  const toggle = document.createElement("button");
  toggle.className = "menu-toggle"; toggle.type = "button"; toggle.setAttribute("aria-expanded","false");
  toggle.setAttribute("aria-controls","primaryNavigation"); toggle.setAttribute("aria-label", getLang()==="hi" ? "मेनू खोलें" : "Open menu");
  toggle.innerHTML = '<span></span><span></span><span></span>';
  const nav = document.createElement("nav"); nav.className = "site-nav"; nav.id = "primaryNavigation";
  nav.dataset.i18nAttr = "aria-label:nav.label"; LINKS.forEach(item => nav.append(navLink(item)));
  const navFooter = document.createElement("div");
  navFooter.className = "site-nav-footer";
  const footerMark = document.createElement("span");
  footerMark.className = "site-nav-footer-mark";
  const footerLogo = document.createElement("img");
  footerLogo.src = LOGO_URL;
  footerLogo.alt = "Rate-GPT logo";
  footerLogo.width = 132;
  footerLogo.height = 42;
  footerLogo.decoding = "async";
  footerMark.append(footerLogo);
  const footerIdentity = document.createElement("span");
  footerIdentity.className = "site-nav-footer-identity";
  const footerTagline = document.createElement("small");
  footerTagline.dataset.i18n = "brand.tag";
  footerIdentity.append(footerTagline);
  navFooter.append(footerMark, footerIdentity);
  nav.append(navFooter);
  const actions = document.createElement("div"); actions.className = "header-actions";
  actions.append(languageToggle(), themeToggle(), toggle);
  inner.append(brand("brand"), nav, actions); header.append(inner);
  const backdrop = document.createElement("button"); backdrop.className = "nav-backdrop";
  backdrop.type = "button"; backdrop.tabIndex = -1; backdrop.setAttribute("aria-label", getLang()==="hi" ? "मेनू बंद करें" : "Close menu");
  document.body.append(backdrop);
  const close = ({ restoreFocus = false } = {}) => {
    nav.classList.remove("is-open"); backdrop.classList.remove("is-visible"); header.classList.remove("menu-open");
    toggle.setAttribute("aria-expanded","false");
    toggle.setAttribute("aria-label", getLang()==="hi" ? "मेनू खोलें" : "Open menu");
    if (restoreFocus) toggle.focus();
  };
  const open = () => {
    nav.classList.add("is-open"); backdrop.classList.add("is-visible"); header.classList.add("menu-open");
    toggle.setAttribute("aria-expanded","true");
    toggle.setAttribute("aria-label", getLang()==="hi" ? "मेनू बंद करें" : "Close menu");
    nav.querySelector("a")?.focus();
  };
  toggle.addEventListener("click", () => toggle.getAttribute("aria-expanded")==="true" ? close() : open());
  backdrop.addEventListener("click", () => close({ restoreFocus: true }));
  nav.addEventListener("click", e => { if (e.target.closest("a")) close(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && nav.classList.contains("is-open")) {
      close({ restoreFocus: true });
      return;
    }
    if (e.key !== "Tab" || !nav.classList.contains("is-open")) return;
    const focusable = [...nav.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && (document.activeElement === first || !nav.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !nav.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
    }
  });
  const mq = window.matchMedia("(min-width: 901px)");
  mq.addEventListener?.("change", e => { if (e.matches) close(); });
}
function renderFooter(footer) {
  footer.replaceChildren();
  footer.classList.add("site-footer");

  const svgNamespace = "http://www.w3.org/2000/svg";
  const landscape = document.createElementNS(svgNamespace, "svg");
  landscape.classList.add("footer-landscape");
  landscape.setAttribute("viewBox", "0 0 1440 260");
  landscape.setAttribute("preserveAspectRatio", "xMidYMax slice");
  landscape.setAttribute("aria-hidden", "true");
  landscape.setAttribute("focusable", "false");
  const landscapePath = (d, className) => {
    const path = document.createElementNS(svgNamespace, "path");
    path.setAttribute("d", d);
    path.classList.add(className);
    return path;
  };
  landscape.append(
    landscapePath("M0 158C132 121 220 181 354 145S574 116 706 150s237-39 366-4 238-44 368-10v124H0Z", "footer-landscape-back"),
    landscapePath("M0 198c184-45 358-6 524 12s340 20 499-10 284-34 417 3v80H0Z", "footer-landscape-front"),
    landscapePath("M0 222c196-40 345-7 529 14s330 16 491-9 288-35 420-3M0 244c205-37 347-3 537 15s330 14 491-9 286-34 412-4", "footer-landscape-fields"),
    landscapePath("M116 225c-1-30 2-52 10-78m-8 56c-13-10-19-20-19-32 13 3 19 13 19 25m1-18c2-15 9-25 21-31 1 14-7 25-21 32m-3 22c-11-8-15-16-15-26 10 2 15 10 15 19m2-18c2-13 8-20 18-25", "footer-landscape-crop"),
    landscapePath("M1324 232c0-30-2-53-10-79m8 56c13-10 19-20 19-32-13 3-19 13-19 25m-1-18c-2-15-9-25-21-31-1 14 7 25 21 32m3 22c11-8 15-16 15-26-10 2-15 10-15 19m-2-18c-2-13-8-20-18-25", "footer-landscape-crop"),
  );

  const inner = document.createElement("div");
  inner.className = "footer-inner wrap";

  const about = document.createElement("section");
  about.className = "footer-about";
  about.setAttribute("aria-label", "Rate-GPT");
  const tagline = document.createElement("p");
  tagline.className = "footer-tagline";
  tagline.dataset.i18n = "footer.tagline";
  const blurb = document.createElement("p");
  blurb.className = "footer-description";
  blurb.dataset.i18n = "footer.blurb";

  const source = document.createElement("a");
  source.className = "footer-source";
  source.href = "https://data.gov.in/";
  source.target = "_blank";
  source.rel = "noopener noreferrer";
  const sourceText = document.createElement("span");
  sourceText.dataset.i18n = "footer.source";
  source.append(sourceText, icon("external", 14));
  const repository = document.createElement("a");
  repository.className = "footer-source footer-repository";
  repository.href = "https://github.com/Mr-Divyansh/Rate-Gpt";
  repository.target = "_blank";
  repository.rel = "noopener noreferrer";
  const repositoryText = document.createElement("span");
  repositoryText.dataset.i18n = "footer.repository";
  repository.append(icon("github", 16), repositoryText, icon("external", 14));
  const badgeList = document.createElement("ul");
  badgeList.className = "footer-badges";
  for (const [key, iconName] of [
    ["footer.badgeFarmers", "sprout"],
    ["footer.badgeTrusted", "info"],
    ["footer.badgeRealtime", "clock"],
  ]) {
    const badge = document.createElement("li");
    badge.append(icon(iconName, 15));
    const label = document.createElement("span");
    label.dataset.i18n = key;
    badge.append(label);
    badgeList.append(badge);
  }
  about.append(brand("brand"), tagline, blurb, source, repository, badgeList);

  const linksSection = document.createElement("section");
  linksSection.className = "footer-links-section";
  const linksHeading = document.createElement("h2");
  linksHeading.className = "footer-heading";
  linksHeading.dataset.i18n = "footer.linksHeading";
  const nav = document.createElement("nav");
  nav.className = "footer-nav";
  nav.dataset.i18nAttr = "aria-label:footer.linksHeading";
  const footerLinks = [
    ["nav.home", "/", "home"],
    ["nav.prices", "/mandi-prices.html", "chart"],
    ["nav.guides", "/guides.html", "book"],
    ["nav.about", "/about.html", "info"],
    ["nav.contact", "/contact.html", "mail"],
  ];
  for (const [key, href, iconName] of footerLinks) {
    const link = document.createElement("a");
    link.className = "footer-link";
    link.href = href;
    link.append(icon(iconName, 18));
    const label = document.createElement("span");
    label.dataset.i18n = key;
    link.append(label);
    const arrow = document.createElement("span");
    arrow.className = "footer-link-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "↗";
    link.append(arrow);
    nav.append(link);
  }
  linksSection.append(linksHeading, nav);

  const help = document.createElement("section");
  help.className = "footer-help";
  help.setAttribute("aria-labelledby", "footerHelpTitle");
  const supportHeader = document.createElement("div");
  supportHeader.className = "footer-support-header";
  const supportIcon = document.createElement("span");
  supportIcon.className = "footer-support-icon";
  supportIcon.append(icon("phone", 22));
  const supportCopy = document.createElement("div");
  const heading = document.createElement("h2");
  heading.className = "footer-heading";
  heading.id = "footerHelpTitle";
  heading.dataset.i18n = "footer.farmerHelp";
  const desc = document.createElement("p");
  desc.className = "footer-help-text";
  desc.dataset.i18n = "footer.farmerHelpText";
  supportCopy.append(heading, desc);
  supportHeader.append(supportIcon, supportCopy);
  const phone = document.createElement("a");
  phone.href = "tel:18001801551";
  phone.className = "footer-helpline";
  phone.textContent = "1800-180-1551";
  const hours = document.createElement("small");
  hours.className = "footer-hours";
  hours.append(icon("clock", 15));
  const hoursText = document.createElement("span");
  hoursText.dataset.i18n = "footer.farmerHours";
  hours.append(hoursText);
  const supportNotice = document.createElement("p");
  supportNotice.className = "footer-support-notice";
  supportNotice.dataset.i18n = "footer.supportNotice";
  const govt = document.createElement("a");
  govt.className = "footer-official-link";
  govt.href = "https://dackkms.gov.in/account/aboutus.aspx";
  govt.target = "_blank";
  govt.rel = "noopener noreferrer";
  const govtLabel = document.createElement("span");
  govtLabel.dataset.i18n = "footer.officialInfo";
  govt.append(govtLabel, icon("external", 14));
  help.append(supportHeader, phone, hours, supportNotice, govt);

  const bottom = document.createElement("div");
  bottom.className = "footer-bottom";
  const bottomCopy = document.createElement("div");
  bottomCopy.className = "footer-bottom-copy";
  const rights = document.createElement("span");
  rights.dataset.year = String(new Date().getFullYear());
  const separator = document.createElement("span");
  separator.className = "footer-bottom-separator";
  separator.setAttribute("aria-hidden", "true");
  const mission = document.createElement("span");
  mission.className = "footer-mission";
  mission.dataset.i18n = "footer.mission";
  bottomCopy.append(rights, separator, mission);
  const legal = document.createElement("nav");
  legal.className = "footer-legal";
  legal.dataset.i18nAttr = "aria-label:footer.legal";
  for (const [key, href] of [["footer.privacy", "/privacy.html"], ["footer.terms", "/terms.html"]]) {
    const link = document.createElement("a");
    link.href = href;
    link.dataset.i18n = key;
    legal.append(link);
  }
  const note = document.createElement("small");
  note.className = "footer-note";
  note.dataset.i18n = "footer.note";
  bottom.append(bottomCopy, legal, note);

  const renderRights = () => {
    rights.textContent = t("footer.rights", { year: rights.dataset.year });
  };

  inner.append(about, linksSection, help, bottom);
  footer.append(landscape, inner);
  renderRights();
  onLangChange(renderRights);
}
const header=document.querySelector("header.site-header"); if(header) renderHeader(header);
let footer=document.querySelector("footer.site-footer");
if(!footer){footer=document.createElement("footer");document.body.append(footer);}
renderFooter(footer);
applyI18n();

// Onboarding is opt-in: visitors can browse immediately and start the tour from the homepage or demo dialog.
function applySharedTranslations() {
  const hi = getLang() === "hi";
  const labels = {
    "nav.contact": hi ? "संपर्क करें" : "Contact",
    "footer.contact": hi ? "संपर्क करें" : "Contact",
    "footer.privacy": hi ? "गोपनीयता नीति" : "Privacy Policy",
    "footer.terms": hi ? "नियम और शर्तें" : "Terms & Conditions",
    "footer.farmerHelp": hi ? "किसान सहायता" : "Farmer Support",
    "footer.farmerHelpText": hi ? "खेती से जुड़ी सलाह के लिए भारत सरकार के किसान कॉल सेंटर से संपर्क करें।" : "For agriculture-related guidance, contact the Government of India Kisan Call Centre.",
    "footer.farmerHours": hi ? "टोल-फ्री · सुबह 6:00 से रात 10:00 बजे · सभी 7 दिन" : "Toll-free · 6:00 AM–10:00 PM · All 7 days",
    "footer.officialInfo": hi ? "आधिकारिक जानकारी ↗" : "Official information ↗",
    "nav.label": hi ? "मुख्य मेनू" : "Main navigation",
    "footer.explore": hi ? "लिंक और जानकारी" : "Explore and support",
    "footer.linksHeading": hi ? "त्वरित लिंक" : "Quick Links"
  };
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const value = labels[el.dataset.i18n];
    if (value) el.textContent = value;
  });
  document.querySelectorAll("[data-i18n-attr]").forEach(el => {
    if (el.dataset.i18nAttr.includes("aria-label:nav.label")) el.setAttribute("aria-label", labels["nav.label"]);
    if (el.dataset.i18nAttr.includes("aria-label:footer.explore")) el.setAttribute("aria-label", labels["footer.explore"]);
  });
}
applySharedTranslations();
onLangChange(applySharedTranslations);

// Localise the static educational sections without replacing their semantic HTML.
function applyEditorialTranslations() {
  const language = getLang() === "hi" ? "hi" : "en";
  document.querySelectorAll(".editorial-section [data-en][data-hi], #advertising-privacy [data-en][data-hi], .guide-page [data-en][data-hi]").forEach((element) => {
    const translated = element.dataset[language];
    if (translated) element.textContent = translated;
  });
  const skip = document.querySelector(".skip-link");
  if (skip) skip.textContent = language === "hi" ? "मुख्य सामग्री पर जाएँ" : "Skip to main content";
}
applyEditorialTranslations();
onLangChange(applyEditorialTranslations);

hydrateIcons();

// Progressive web app support. The service worker caches only static shell
// assets and never intercepts /api responses or user data.
if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js").catch((error) => {
      console.error("Service worker registration failed", error);
    });
  }, { once: true });
}
