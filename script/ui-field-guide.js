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


  // Accordion disclosure.
  const accordionTrigger = root.querySelector(".ui-accordion-trigger");
  const accordionPanel = root.querySelector("#ui-accordion-panel");
  accordionTrigger?.addEventListener("click", () => {
    const expanded = accordionTrigger.getAttribute("aria-expanded") !== "true";
    accordionTrigger.setAttribute("aria-expanded", String(expanded));
    accordionPanel.hidden = !expanded;
  });

  // Tooltip disclosure, including Escape and outside-click dismissal.
  const tooltipTrigger = root.querySelector(".ui-tooltip-trigger");
  const tooltipCopy = root.querySelector("#ui-tooltip-copy");
  const tooltipHint = root.querySelector(".ui-tooltip-hint");
  function setTooltipOpen(open, restoreFocus = false) {
    if (!tooltipTrigger || !tooltipCopy) return;
    tooltipCopy.hidden = !open;
    tooltipTrigger.setAttribute("aria-expanded", String(open));
    tooltipHint.textContent = open
      ? copy("Helpful note is open. Select ? again or press Escape to close.", "मदद वाला नोट खुला है। बंद करने के लिए ? फिर चुनें या Escape दबाएँ।")
      : copy("Select the ? to reveal a helpful note.", "जानकारी देखने के लिए ? चुनें।");
    if (restoreFocus) tooltipTrigger.focus();
  }
  let tooltipPointerActivation = false;
  tooltipTrigger?.addEventListener("pointerdown", () => { tooltipPointerActivation = true; });
  tooltipTrigger?.addEventListener("focus", () => { if (!tooltipPointerActivation) setTooltipOpen(true); });
  tooltipTrigger?.addEventListener("blur", () => setTooltipOpen(false));
  tooltipTrigger?.addEventListener("click", () => {
    const shouldOpen = tooltipPointerActivation ? tooltipTrigger.getAttribute("aria-expanded") !== "true" : true;
    tooltipPointerActivation = false;
    setTooltipOpen(shouldOpen);
  });
  document.addEventListener("click", (event) => {
    if (tooltipCopy && !tooltipCopy.hidden && !tooltipCopy.contains(event.target) && !tooltipTrigger?.contains(event.target)) setTooltipOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && tooltipCopy && !tooltipCopy.hidden) setTooltipOpen(false, true);
  });

  // Inline validation preserves the entered value and explains the correction.
  const marketInput = root.querySelector("#ui-market-name");
  const validateMarket = root.querySelector("#ui-validate-market");
  const validationMessage = root.querySelector("#ui-validation-message");
  let validationState = "idle";
  function renderValidationMessage() {
    if (!marketInput || !validationMessage) return;
    validationMessage.classList.toggle("is-error", validationState === "invalid");
    validationMessage.classList.toggle("is-success", validationState === "valid");
    if (validationState === "invalid") {
      validationMessage.textContent = copy("Enter at least 3 characters so the market can be identified.", "मंडी की पहचान के लिए कम से कम 3 अक्षर लिखें।");
      marketInput.setAttribute("aria-invalid", "true");
    } else if (validationState === "valid") {
      validationMessage.textContent = copy("Looks good — the sample market name is ready.", "ठीक है — उदाहरण मंडी का नाम तैयार है।");
      marketInput.setAttribute("aria-invalid", "false");
    } else {
      validationMessage.textContent = copy("Enter a market name to try validation.", "वैलिडेशन आज़माने के लिए मंडी का नाम लिखें।");
      marketInput.setAttribute("aria-invalid", "false");
    }
  }
  validateMarket?.addEventListener("click", () => {
    validationState = marketInput.value.trim().length >= 3 ? "valid" : "invalid";
    renderValidationMessage();
  });
  marketInput?.addEventListener("input", () => {
    validationState = "idle";
    renderValidationMessage();
  });

  // Fixed local suggestion list: no external request or tracking.
  const cropQuery = root.querySelector("#ui-crop-query");
  const cropList = root.querySelector("#ui-crop-suggestions");
  const cropFeedback = root.querySelector("#ui-crop-feedback");
  const cropOptions = [...(cropList?.querySelectorAll("[data-crop]") || [])];
  function closeCropSuggestions() {
    if (!cropList || !cropQuery) return;
    cropList.hidden = true;
    cropQuery.setAttribute("aria-expanded", "false");
  }
  cropQuery?.addEventListener("input", () => {
    const query = cropQuery.value.trim().toLowerCase();
    const matches = cropOptions.filter((option) => {
      const match = !query || option.dataset.crop.toLowerCase().includes(query);
      option.hidden = !match;
      return match;
    });
    cropList.hidden = !query || matches.length === 0;
    cropQuery.setAttribute("aria-expanded", String(!cropList.hidden));
    cropFeedback.textContent = !query
      ? copy("Type a crop name to see suggestions.", "सुझाव देखने के लिए फसल का नाम लिखें।")
      : matches.length
        ? copy(matches.length + " matching suggestion(s).", matches.length + " मिलते-जुलते सुझाव।")
        : copy("No matching crops in this small demo list.", "इस छोटे डेमो में कोई फसल मेल नहीं खाती।");
  });
  cropOptions.forEach((option) => {
    option.addEventListener("click", () => {
      cropQuery.value = option.dataset.crop;
      closeCropSuggestions();
      cropFeedback.textContent = copy(option.dataset.crop + " selected — demo only.", option.dataset.crop + " चुनी — सिर्फ़ डेमो।");
      cropQuery.focus();
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && cropList && !cropList.hidden) {
      closeCropSuggestions();
      cropQuery?.focus();
    }
  });
  cropQuery?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeCropSuggestions();
    if (event.key === "ArrowDown" && cropList && !cropList.hidden) {
      event.preventDefault();
      cropOptions.find((option) => !option.hidden)?.focus();
    }
  });
  document.addEventListener("click", (event) => {
    if (cropList && !cropList.hidden && !cropList.contains(event.target) && !cropQuery?.contains(event.target)) closeCropSuggestions();
  });


  // Loading state prevents repeated submission and confirms completion.
  const loadingButton = root.querySelector("#ui-loading-button");
  const loadingFeedback = root.querySelector("#ui-loading-feedback");
  let loadingActive = false;
  function renderLoadingState() {
    if (!loadingButton || !loadingFeedback) return;
    loadingButton.textContent = loadingActive ? copy("Loading…", "लोड हो रहा है…") : copy("Load sample data", "उदाहरण डेटा लोड करें");
    if (!loadingActive && loadingFeedback.dataset.done === "true") {
      loadingFeedback.textContent = copy("Sample data loaded. You can try again.", "उदाहरण डेटा लोड हो गया। आप फिर से आज़मा सकते हैं।");
    } else if (!loadingActive) {
      loadingFeedback.textContent = copy("Ready when you are.", "आपके क्लिक का इंतज़ार है।");
    } else {
      loadingFeedback.textContent = copy("Please wait — the demo is loading.", "रुकें — डेमो लोड हो रहा है।");
    }
  }
  loadingButton?.addEventListener("click", () => {
    if (loadingActive) return;
    loadingActive = true;
    loadingFeedback.dataset.done = "false";
    loadingButton.disabled = true;
    renderLoadingState();
    window.setTimeout(() => {
      loadingActive = false;
      loadingButton.disabled = false;
      loadingFeedback.dataset.done = "true";
      renderLoadingState();
    }, 700);
  });

  // Toast message has timed and manual dismissal.
  const toastButton = root.querySelector("#ui-toast-button");
  const toastMessage = root.querySelector("#ui-toast-message");
  const toastClose = root.querySelector("#ui-toast-close");
  let toastTimer = 0;
  function hideToast() {
    if (toastMessage) toastMessage.hidden = true;
    window.clearTimeout(toastTimer);
  }
  toastButton?.addEventListener("click", () => {
    if (!toastMessage) return;
    toastMessage.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(hideToast, 4000);
  });
  toastClose?.addEventListener("click", hideToast);


  // Skeleton preview swaps to illustrative content when ready.
  const skeletonDemo = root.querySelector("#ui-skeleton-demo");
  const skeletonLoading = root.querySelector("#ui-skeleton-loading");
  const skeletonResult = root.querySelector("#ui-skeleton-result");
  const skeletonButton = root.querySelector("#ui-skeleton-button");
  let skeletonActive = false;
  function renderSkeletonState() {
    if (!skeletonButton) return;
    skeletonButton.textContent = skeletonActive ? copy("Loading preview…", "प्रीव्यू लोड हो रहा है…") : copy("Preview loading state", "लोडिंग स्टेट देखें");
  }
  skeletonButton?.addEventListener("click", () => {
    if (skeletonActive) return;
    skeletonActive = true;
    skeletonDemo.setAttribute("aria-busy", "true");
    skeletonLoading.hidden = false;
    skeletonResult.hidden = true;
    skeletonButton.disabled = true;
    renderSkeletonState();
    window.setTimeout(() => {
      skeletonActive = false;
      skeletonDemo.setAttribute("aria-busy", "false");
      skeletonLoading.hidden = true;
      skeletonResult.hidden = false;
      skeletonButton.disabled = false;
      renderSkeletonState();
    }, 800);
  });


  // Progress text, percent and ARIA value always describe the same step.
  const progressTrack = root.querySelector("#ui-progress-track");
  const progressStep = root.querySelector("#ui-progress-step");
  const progressPercent = root.querySelector("#ui-progress-percent");
  const progressCopy = root.querySelector("#ui-progress-copy");
  const progressNext = root.querySelector("#ui-progress-next");
  let currentProgressStep = 1;
  function renderProgress() {
    if (!progressTrack || !progressStep || !progressPercent || !progressCopy || !progressNext) return;
    const messages = [
      ["Choose your location.", "अपनी जगह चुनें।"],
      ["Choose a market.", "मंडी चुनें।"],
      ["Review your selection.", "अपना चयन जाँचें।"],
    ];
    progressTrack.dataset.step = String(currentProgressStep);
    progressTrack.setAttribute("aria-valuenow", String(currentProgressStep));
    progressStep.textContent = copy("Step " + currentProgressStep + " of 3", "चरण " + currentProgressStep + " / 3");
    progressPercent.textContent = Math.round((currentProgressStep / 3) * 100) + "%";
    progressCopy.textContent = getLang() === "hi" ? messages[currentProgressStep - 1][1] : messages[currentProgressStep - 1][0];
    progressNext.textContent = currentProgressStep === 3 ? copy("Start again", "फिर शुरू करें") : copy("Next step", "अगला चरण");
  }
  progressNext?.addEventListener("click", () => {
    currentProgressStep = currentProgressStep === 3 ? 1 : currentProgressStep + 1;
    renderProgress();
  });
  renderProgress();

  // Keep dynamic demo messages in the selected site language.
  onLangChange(() => {
    if (menuTrigger && menuTrigger.getAttribute("aria-expanded") !== "true") setMenuOpen(false);
    if (sampleSwitch && toggleFeedback) {
      toggleFeedback.textContent = copy(
        sampleSwitch.getAttribute("aria-checked") === "true" ? "Alerts are on in this demo." : "Alerts are off in this demo.",
        sampleSwitch.getAttribute("aria-checked") === "true" ? "इस डेमो में अलर्ट चालू हैं।" : "इस डेमो में अलर्ट बंद हैं।",
      );
    }
    if (tooltipCopy && !tooltipCopy.hidden) setTooltipOpen(true);
    if (tooltipCopy?.hidden && tooltipHint) tooltipHint.textContent = copy("Select the ? to reveal a helpful note.", "जानकारी देखने के लिए ? चुनें।");
    if (validationMessage) renderValidationMessage();
    if (cropQuery) cropQuery.placeholder = copy("Try Apple, Wheat or Maize", "Apple, Wheat या Maize लिखें");
    if (loadingButton) renderLoadingState();
    if (skeletonButton) renderSkeletonState();
    renderProgress();
    updateRange();
  });
}
