(function (window, document) {
  "use strict";

  var STORAGE_KEY = "rategpt-optional-analytics-consent-v1";
  var PROJECT_ID = "zjvhmkh7zd";
  var root = document.documentElement;
  var navigatorObject = window.navigator || {};
  var privacySignal = navigatorObject.globalPrivacyControl === true ||
    navigatorObject.doNotTrack === "1" || window.doNotTrack === "1";

  function readChoice() {
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return null;
    }
  }

  function saveChoice(value) {
    try {
      window.localStorage.setItem(STORAGE_KEY, value);
    } catch (error) {
      // Without storage, the selection applies only to the current page view.
    }
  }

  function loadClarityAfterConsent() {
    if (window.__rateGptClarityLoaded || privacySignal) return;
    var clarity = window.clarity = window.clarity || function () {
      (clarity.q = clarity.q || []).push(arguments);
    };
    // Ad storage stays denied: Rate-GPT uses Clarity only for optional analytics.
    // This is not a Google AdSense CMP or an advertising consent signal.
    clarity("consentv2", {
      ad_Storage: "denied",
      analytics_Storage: "granted"
    });
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.clarity.ms/tag/" + PROJECT_ID;
    script.referrerPolicy = "strict-origin-when-cross-origin";
    script.onload = function () { window.__rateGptClarityLoaded = true; };
    (document.head || document.documentElement).appendChild(script);
  }

  var choice = readChoice();
  if (choice === "granted" && !privacySignal) loadClarityAfterConsent();
  if (privacySignal) saveChoice("denied");

  function createElement(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function createPrivacyControls() {
    if (!document.body || document.getElementById("rateGptPrivacyControls")) return;
    var isHindi = (root.lang || "en").toLowerCase().startsWith("hi");
    var controls = createElement("section", "privacy-controls");
    controls.id = "rateGptPrivacyControls";
    controls.setAttribute("aria-label", isHindi ? "गोपनीयता विकल्प" : "Privacy choices");

    var panel = createElement("div", "privacy-consent-panel");
    panel.id = "rateGptPrivacyPanel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "false");
    panel.setAttribute("aria-labelledby", "rateGptPrivacyTitle");
    panel.hidden = choice === "granted" || choice === "denied";

    var title = createElement("h2", "privacy-consent-title",
      isHindi ? "वैकल्पिक analytics" : "Optional analytics");
    title.id = "rateGptPrivacyTitle";

    var copy = createElement("p", "privacy-consent-copy",
      privacySignal
        ? (isHindi
          ? "आपके browser का privacy signal पहचाना गया है। Microsoft Clarity analytics इस visit के लिए बंद रहेगा।"
          : "Your browser privacy signal was detected. Microsoft Clarity analytics will remain disabled for this visit.")
        : (isHindi
          ? "Rate-GPT Microsoft Clarity का उपयोग वैकल्पिक website analytics के लिए करता है। Allow analytics चुनने पर Clarity आपके site उपयोग को समझने के लिए analytics cookies का उपयोग कर सकता है। Reject करने पर Clarity script लोड नहीं होगा। यह विकल्प Google AdSense advertising consent को नियंत्रित नहीं करता।"
          : "Rate-GPT uses Microsoft Clarity for optional website analytics. If you allow analytics, Clarity may use analytics cookies to understand how visitors use this site. If you reject, the Clarity script will not load. This choice does not control Google AdSense advertising consent."));
    var privacyLink = createElement("a", "privacy-consent-link",
      isHindi ? "Privacy Policy पढ़ें" : "Read the Privacy Policy");
    privacyLink.href = "/privacy.html#analytics-privacy";

    var actions = createElement("div", "privacy-consent-actions");
    var reject = createElement("button", "privacy-consent-button privacy-consent-reject",
      isHindi ? "वैकल्पिक analytics अस्वीकार करें" : "Reject optional analytics");
    reject.type = "button";
    reject.addEventListener("click", function () {
      saveChoice("denied");
      if (typeof window.clarity === "function") {
        window.clarity("consentv2", {
          ad_Storage: "denied",
          analytics_Storage: "denied"
        });
      }
      panel.hidden = true;
      settings.hidden = false;
      settings.setAttribute("aria-expanded", "false");
      if (window.__rateGptClarityLoaded) {
        window.location.reload();
      }
    });

    var accept = createElement("button", "privacy-consent-button privacy-consent-accept",
      isHindi ? "Analytics की अनुमति दें" : "Allow analytics");
    accept.type = "button";
    accept.hidden = privacySignal;
    accept.addEventListener("click", function () {
      saveChoice("granted");
      loadClarityAfterConsent();
      panel.hidden = true;
      settings.hidden = false;
      settings.setAttribute("aria-expanded", "false");
    });

    var settings = createElement("button", "privacy-settings-button",
      isHindi ? "गोपनीयता सेटिंग्स" : "Privacy settings");
    settings.type = "button";
    settings.setAttribute("aria-controls", "rateGptPrivacyPanel");
    settings.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
    settings.addEventListener("click", function () {
      panel.hidden = !panel.hidden;
      settings.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
      if (!panel.hidden) title.focus();
    });
    title.tabIndex = -1;

    function updateLanguage() {
      isHindi = (root.lang || "en").toLowerCase().startsWith("hi");
      controls.setAttribute("aria-label", isHindi ? "गोपनीयता विकल्प" : "Privacy choices");
      title.textContent = isHindi ? "वैकल्पिक analytics" : "Optional analytics";
      copy.textContent = privacySignal
        ? (isHindi
          ? "आपके browser का privacy signal पहचाना गया है। Microsoft Clarity analytics इस visit के लिए बंद रहेगा।"
          : "Your browser privacy signal was detected. Microsoft Clarity analytics will remain disabled for this visit.")
        : (isHindi
          ? "Rate-GPT Microsoft Clarity का उपयोग वैकल्पिक website analytics के लिए करता है। Allow analytics चुनने पर Clarity आपके site उपयोग को समझने के लिए analytics cookies का उपयोग कर सकता है। Reject करने पर Clarity script लोड नहीं होगा। यह विकल्प Google AdSense advertising consent को नियंत्रित नहीं करता।"
          : "Rate-GPT uses Microsoft Clarity for optional website analytics. If you allow analytics, Clarity may use analytics cookies to understand how visitors use this site. If you reject, the Clarity script will not load. This choice does not control Google AdSense advertising consent.");
      privacyLink.textContent = isHindi ? "Privacy Policy पढ़ें" : "Read the Privacy Policy";
      reject.textContent = isHindi ? "वैकल्पिक analytics अस्वीकार करें" : "Reject optional analytics";
      accept.textContent = isHindi ? "Analytics की अनुमति दें" : "Allow analytics";
      settings.textContent = isHindi ? "गोपनीयता सेटिंग्स" : "Privacy settings";
    }

    updateLanguage();
    if (typeof window.MutationObserver === "function") {
      var languageObserver = new window.MutationObserver(updateLanguage);
      languageObserver.observe(root, { attributes: true, attributeFilter: ["lang"] });
    }

    actions.append(reject, accept);
    panel.append(title, copy, privacyLink, actions);
    controls.append(panel, settings);
    document.body.appendChild(controls);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createPrivacyControls, { once: true });
  } else {
    createPrivacyControls();
  }
})(window, document);
