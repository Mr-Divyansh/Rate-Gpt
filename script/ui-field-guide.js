import { getLang, onLangChange } from "./i18n.js";

const root = document.querySelector(".page-ui-field-guide");
if (root) {
  const copy = (en, hi) => getLang() === "hi" ? hi : en;

  // Snapshot tabs: switch the explanatory view without navigating away.
  const snapshotTabs = [...root.querySelectorAll("[data-snapshot-tab]")];
  const snapshotPanels = [...root.querySelectorAll("[data-snapshot-panel]")];
  function activateTab(tabs, panels, value, tabAttr, panelAttr) {
    tabs.forEach((tab) => {
      const selected = tab.getAttribute(tabAttr) === value;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    panels.forEach((panel) => {
      panel.hidden = panel.getAttribute(panelAttr) !== value;
    });
  }
  snapshotTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(snapshotTabs, snapshotPanels, tab.dataset.snapshotTab, "data-snapshot-tab", "data-snapshot-panel"));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const next = snapshotTabs[(index + (event.key === "ArrowRight" ? 1 : -1) + snapshotTabs.length) % snapshotTabs.length];
      next.focus();
      next.click();
    });
  });

  // Pattern picker: scroll to a demo and make the selected example explicit.
  const patternButtons = [...root.querySelectorAll("[data-interaction-select]")];
  const patternCards = [...root.querySelectorAll("[data-pattern-card]")];
  patternButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.interactionSelect;
      patternButtons.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      patternCards.forEach((card) => card.classList.toggle("is-selected", card.dataset.patternCard === key));
      root.querySelector("#pattern-" + key)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    });
  });

  // Example tabs use proper tab semantics and keep the visible panel in sync.
  const demoTabs = [...root.querySelectorAll("[data-demo-tab]")];
  const demoPanels = [...root.querySelectorAll("[data-demo-panel]")];
  demoTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(demoTabs, demoPanels, tab.dataset.demoTab, "data-demo-tab", "data-demo-panel"));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const next = demoTabs[(index + (event.key === "ArrowRight" ? 1 : -1) + demoTabs.length) % demoTabs.length];
      next.focus();
      next.click();
    });
  });

  // Menu demo: dismiss on outside click and Escape, restoring focus.
  const menuTrigger = root.querySelector(".ui-menu-trigger");
  const menu = root.querySelector("#ui-demo-menu");
  const menuFeedback = root.querySelector(".ui-menu-feedback");
  function setMenuOpen(open, restoreFocus = false) {
    if (!menuTrigger || !menu) return;
    menu.hidden = !open;
    menuTrigger.setAttribute("aria-expanded", String(open));
    if (restoreFocus) menuTrigger.focus();
    menuFeedback.textContent = open
      ? copy("Menu open. Choose an option or press Escape.", "मेनू खुला है। विकल्प चुनें या Escape दबाएँ।")
      : copy("The menu is closed. Try opening it.", "मेनू बंद है। इसे खोलकर देखें।");
  }
  menuTrigger?.addEventListener("click", () => setMenuOpen(menuTrigger.getAttribute("aria-expanded") !== "true"));
  menu?.querySelectorAll("[data-menu-choice]").forEach((item) => {
    item.addEventListener("click", () => {
      const labels = {
        prices: ["Mandi prices selected — demo only.", "मंडी भाव चुना — सिर्फ़ डेमो।"],
        weather: ["Weather selected — demo only.", "मौसम चुना — सिर्फ़ डेमो।"],
        guides: ["Guides selected — demo only.", "गाइड चुनी — सिर्फ़ डेमो।"],
      };
      menuFeedback.textContent = copy(...(labels[item.dataset.menuChoice] || labels.prices));
      setMenuOpen(false, true);
    });
  });
  document.addEventListener("click", (event) => {
    if (menu && !menu.hidden && !menu.contains(event.target) && !menuTrigger?.contains(event.target)) setMenuOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu && !menu.hidden) setMenuOpen(false, true);
  });

  // Switch demo: semantic state plus visible, bilingual feedback.
  const sampleSwitch = root.querySelector(".ui-switch");
  const toggleFeedback = root.querySelector(".ui-toggle-feedback");
  sampleSwitch?.addEventListener("click", () => {
    const enabled = sampleSwitch.getAttribute("aria-checked") !== "true";
    sampleSwitch.setAttribute("aria-checked", String(enabled));
    toggleFeedback.textContent = enabled
      ? copy("Alerts are on in this demo.", "इस डेमो में अलर्ट चालू हैं।")
      : copy("Alerts are off in this demo.", "इस डेमो में अलर्ट बंद हैं।");
  });

  // Press demo: count activations, not pointer-down events, so keyboard works too.
  const tapButton = root.querySelector(".ui-tap-button");
  const tapCount = root.querySelector(".ui-tap-count strong");
  let taps = 0;
  tapButton?.addEventListener("click", () => {
    taps += 1;
    tapCount.textContent = String(taps);
  });

  // Range demo: update the visible value and a simple descriptive state.
  const range = root.querySelector("#ui-arrival-range");
  const output = root.querySelector("#ui-arrival-output");
  const result = root.querySelector("#ui-arrival-result");
  function updateRange() {
    if (!range || !output || !result) return;
    const value = Number(range.value);
    output.value = value + "%";
    output.textContent = value + "%";
    result.textContent = value < 34
      ? copy("Low", "कम")
      : value > 67
        ? copy("High", "ज़्यादा")
        : copy("Balanced", "संतुलित");
  }
  range?.addEventListener("input", updateRange);
  range?.addEventListener("change", updateRange);
  updateRange();

  // Keep dynamic demo messages in the selected site language.
  onLangChange(() => {
    if (menuTrigger && menuTrigger.getAttribute("aria-expanded") !== "true") setMenuOpen(false);
    if (sampleSwitch && toggleFeedback) {
      toggleFeedback.textContent = copy(
        sampleSwitch.getAttribute("aria-checked") === "true" ? "Alerts are on in this demo." : "Alerts are off in this demo.",
        sampleSwitch.getAttribute("aria-checked") === "true" ? "इस डेमो में अलर्ट चालू हैं।" : "इस डेमो में अलर्ट बंद हैं।",
      );
    }
    updateRange();
  });
}
