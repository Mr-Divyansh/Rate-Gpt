import { startMandiNavGuide } from "./mandi-nav-guide.js";

export function showFirstVisitWelcome({ openImmediately = false } = {}) {
  if (!document.querySelector('link[data-onboarding-styles]')) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = new URL("../style/onboarding.css", import.meta.url).href;
    link.dataset.onboardingStyles = "true";
    document.head.append(link);
  }

  const hi = document.documentElement.lang.toLowerCase().startsWith("hi");
  const markWelcomeSeen = () => {
    try {
      window.localStorage.setItem("rateGptWelcomeSeen", "1");
      window.localStorage.setItem("rateGptDeviceVisited", "1");
    } catch {
      // Storage may be unavailable; the prompt is still dismissible this visit.
    }
  };

  const openWelcomeDialog = () => {
    let shouldStartWebsiteGuide = false;
    const dialog = document.createElement("dialog");
    dialog.className = "onboarding-dialog";
    dialog.id = "rateGptWelcomeDialog";
    dialog.setAttribute("aria-labelledby", "onboardingTitle");
  
    // This is the farmer-benefits introduction shown before any detailed tour.
    // Keep the copy focused on real farmer decisions Rate-GPT can support:
    // comparing available mandi prices, finding alternatives, and reading price data.
    const showThankYou = () => {
      dialog.innerHTML = `
        <div class="onboarding-card onboarding-card--thanks onboarding-card--benefits">
          <div class="onboarding-art-wrap">
            <img class="onboarding-art" src="/Images/Characte_For_RateGPT/Characte_For_RateGPT_Thinking.webp" alt="${hi ? "सोचता हुआ किसान" : "Farmer thinking about crop prices"}" width="320" height="320" loading="eager" fetchpriority="high" decoding="async">
          </div>
          <div class="onboarding-copy">
            <div class="onboarding-progress" role="group" aria-label="${hi ? "परिचय की प्रगति" : "Introduction progress"}">
              <div class="onboarding-progress-meta">
                <span>${hi ? "आपकी Rate-GPT यात्रा" : "YOUR RATE-GPT JOURNEY"}</span>
                <span>${hi ? "01 / 02" : "01 / 02"}</span>
              </div>
              <div class="onboarding-progress-track" role="progressbar" aria-label="${hi ? "परिचय की प्रगति" : "Introduction progress"}" aria-valuemin="0" aria-valuemax="2" aria-valuenow="1">
                <span></span>
              </div>
            </div>
            <p class="onboarding-eyebrow">${hi ? "किसानों की रोज़मर्रा की चुनौतियाँ" : "REAL CHALLENGES. CLEARER MARKET INFORMATION."}</p>
            <h2 id="onboardingTitle">${hi ? "फसल बेचने से पहले सही मंडी का भाव जानें" : "Know your mandi options before you sell"}</h2>
            <p class="onboarding-message">${hi
              ? "किसानों के सामने अक्सर एक बड़ा सवाल होता है — मेरी फसल का सही भाव कहाँ मिल सकता है? हर मंडी का भाव पता करना और उनकी तुलना करना आसान नहीं होता। Rate-GPT यह जानकारी एक जगह समझने में मदद करता है।"
              : "One big question for farmers is: where can I find a better price for my crop? Checking different mandis and comparing their rates is not always easy. Rate-GPT brings useful market information together so you can compare your options."}</p>
            <ul class="onboarding-benefits">
              <li>${hi ? "मंडी की जानकारी: जानें कि आपकी फसल के भाव अलग-अलग मंडियों में क्या चल रहे हैं।" : "See market differences: Check how prices for your crop vary across available mandis."}</li>
              <li>${hi ? "बेहतर विकल्प खोजें: सिर्फ एक मंडी पर निर्भर रहने के बजाय दूसरी मंडियों से तुलना करें।" : "Compare before deciding: Look beyond one mandi and explore other reported market options."}</li>
              <li>${hi ? "भाव को समझें: न्यूनतम, अधिकतम, मॉडल भाव और आवक देखकर जानकारी के साथ फैसला लें।" : "Understand the rates: Use minimum, maximum, modal prices and arrivals to make a more informed choice."}</li>
            </ul>
            <p class="onboarding-note onboarding-assistant-note">${hi ? "चिंता न करें — Rate-GPT किसान सहायक आपको मंडी की जानकारी समझने में मदद करेगा।" : "Don’t worry — your Rate-GPT Farmer Assistant will help you make sense of mandi information."}</p>
            <div class="onboarding-actions onboarding-actions--single">
              <button class="btn btn-primary onboarding-continue" type="button">${hi ? "आगे बढ़ें" : "Continue"} <span aria-hidden="true">→</span></button>
            </div>
          </div>
        </div>
      `;
      // Keep this explicit null-safe lookup: the Continue action is part of
      // the benefits screen and advances to the final farmer-led price action.
      const continueButton = dialog.querySelector(".onboarding-continue");
      if (continueButton) {
        continueButton.addEventListener("click", showSolution);
        continueButton.focus();
      }
    };
  
    // The second screen tells the farmer, in a simple first-person story,
    // how Rate-GPT helps them compare available market information.
    // Keep this as a single-screen experience: no internal scrolling.
    const showSolution = () => {
      dialog.innerHTML = `
        <div class="onboarding-card onboarding-card--solution">
          <div class="onboarding-art-wrap">
            <img class="onboarding-art" src="/Images/Characte_For_RateGPT/Characte_For_RateGPT_Tell.webp" alt="${hi ? "मंडी भाव के बारे में बताते हुए किसान" : "Farmer explaining how to explore mandi prices"}" width="320" height="320" fetchpriority="high" decoding="async">
          </div>
          <div class="onboarding-copy">
            <div class="onboarding-progress" role="group" aria-label="${hi ? "परिचय की प्रगति" : "Introduction progress"}">
              <div class="onboarding-progress-meta">
                <span>${hi ? "आपकी Rate-GPT यात्रा" : "YOUR RATE-GPT JOURNEY"}</span>
                <span>02 / 02</span>
              </div>
              <div class="onboarding-progress-track onboarding-progress-track--complete" role="progressbar" aria-label="${hi ? "परिचय की प्रगति" : "Introduction progress"}" aria-valuemin="0" aria-valuemax="2" aria-valuenow="2">
                <span></span>
              </div>
            </div>
            <p class="onboarding-eyebrow">${hi ? "अब मंडी की जानकारी हुई आसान" : "HERE'S HOW RATE-GPT HELPS"}</p>
            <h2 id="onboardingTitle">${hi ? "Rate-GPT से मुझे सही जानकारी मिलने लगी" : "Rate-GPT helped me make sense of mandi prices"}</h2>
            <p class="onboarding-message">${hi
              ? "फिर मैंने Rate-GPT इस्तेमाल किया। अब मुझे अलग-अलग मंडियों के उपलब्ध भाव एक जगह देखने और उनकी तुलना करने में मदद मिलती है।"
              : "Then I tried Rate-GPT. It helped me explore available prices across different mandis, compare my options and understand the market before deciding where to sell."}</p>
            <ul class="onboarding-benefits onboarding-solution-points">
              <li>${hi ? "अब मैं अपनी फसल के भाव कई मंडियों में देख सकता हूँ।" : "I can check how the price of my crop differs across available mandis."}</li>
              <li>${hi ? "अब मुझे अपनी स्थानीय मंडी के अलावा दूसरी मंडियों के विकल्प भी पता चलते हैं।" : "I can look beyond my usual mandi and discover other reported market options."}</li>
              <li>${hi ? "न्यूनतम, अधिकतम, मॉडल भाव और आवक देखकर मैं बेहतर जानकारी के साथ फैसला कर सकता हूँ।" : "I can use minimum, maximum, modal prices and arrivals to make a more informed selling decision."}</li>
            </ul>
            <p class="onboarding-note onboarding-assistant-note">${hi ? "Rate-GPT आपको जानकारी देता है — फैसला आप अपनी जरूरत और बाजार की स्थिति देखकर लें।" : "Rate-GPT gives you useful information. You stay in control of your selling decision."}</p>
            <div class="onboarding-actions onboarding-actions--single">
              <button class="btn btn-primary onboarding-continue" type="button">${hi ? "जारी रखें" : "Continue"} <span aria-hidden="true">→</span></button>
            </div>
          </div>
        </div>
      `;
      const continueButton = dialog.querySelector(".onboarding-continue");
      if (continueButton) {
        // Only visitors who chose View tutorial get the guided Mandi Prices spotlight.
        // Skipping the tutorial still closes the introduction without launching it.
        continueButton.addEventListener("click", () => {
          markWelcomeSeen();
          dialog.close();
          if (shouldStartWebsiteGuide) startMandiNavGuide();
        });
        continueButton.focus();
      }
    };
  
    dialog.innerHTML = `
      <div class="onboarding-card">
        <div class="onboarding-art-wrap">
          <img class="onboarding-art" src="/Images/Characte_For_RateGPT/Characte_For_RateGPT_Namaste.webp" alt="" width="320" height="320" loading="eager" fetchpriority="high" decoding="async">
        </div>
        <div class="onboarding-copy">
          <p class="onboarding-eyebrow">${hi ? "RATE-GPT में आपका स्वागत है" : "WELCOME TO RATE-GPT"}</p>
          <h2 id="onboardingTitle">${hi ? "नमस्ते! पहली बार आए हैं?" : "Hello! First time here?"}</h2>
          <p class="onboarding-message">${hi
            ? "क्या आप Rate-GPT इस्तेमाल करना सीखना चाहेंगे? हमारा Farmer Assistant आपको मंडी भाव देखने और वेबसाइट की सुविधाएँ समझने में मदद करेगा।"
            : "Would you like a quick tour? Your Farmer Assistant can show you how to explore mandi prices and use Rate-GPT with ease."}</p>
          <div class="onboarding-actions">
            <button class="btn btn-primary onboarding-view" type="button">${hi ? "झटपट टूर शुरू करें" : "Take a quick tour"}</button>
            <button class="btn onboarding-skip" type="button">${hi ? "ट्यूटोरियल छोड़ें" : "Skip tutorial"}</button>
          </div>
          <p class="onboarding-note">${hi ? "मदद के लिए आप कभी भी मेन्यू देख सकते हैं।" : "You can always find help in the menu."}</p>
        </div>
      </div>
    `;
  
    document.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    });
    dialog.querySelector(".onboarding-skip").addEventListener("click", () => {
      // Skip means skip the entire introduction and every follow-up spotlight.
      shouldStartWebsiteGuide = false;
      markWelcomeSeen();
      dialog.close();
      dialog.remove();
    });
    // This dialog is opt-in. Native Escape handling remains enabled, and the
    // close event cleans up the dialog when a visitor dismisses it.
  
    // The old "Let's explore mandi prices" Step 1 screen is intentionally
    // removed from the active flow for now. The detailed navigation tutorial
    // can be brought back as a later step after this benefits introduction.
    dialog.querySelector(".onboarding-view").addEventListener("click", () => {
      shouldStartWebsiteGuide = true;
      showThankYou();
    });
  
    dialog.showModal();
    dialog.querySelector(".onboarding-view").focus();
  };

  // Replays are opened directly because the visitor explicitly requested them.
  if (openImmediately) {
    document.querySelector(".onboarding-prompt")?.remove();
    openWelcomeDialog();
    return;
  }

  const heroActions = document.querySelector(".page-home .hero-copy .hero-actions");
  if (!heroActions) return;

  // A first visit should never be blocked by an automatically opened modal.
  document.querySelector(".onboarding-prompt")?.remove();
  const prompt = document.createElement("aside");
  prompt.className = "onboarding-prompt";
  prompt.setAttribute("aria-label", hi ? "Rate-GPT का वैकल्पिक परिचय" : "Optional Rate-GPT quick tour");
  prompt.innerHTML = `
    <div class="onboarding-prompt__copy">
      <p class="onboarding-prompt__eyebrow">${hi ? "पहली बार Rate-GPT पर?" : "NEW TO RATE-GPT?"}</p>
      <p class="onboarding-prompt__message">${hi
        ? "मंडी भाव और उपलब्ध बाज़ार विकल्पों को समझने के लिए छोटा-सा टूर देखें।"
        : "See how to find mandi prices and compare available market options."}</p>
    </div>
    <div class="onboarding-prompt__actions">
      <button class="onboarding-prompt__start" type="button" aria-haspopup="dialog" aria-controls="rateGptWelcomeDialog">${hi ? "झटपट टूर शुरू करें" : "Take a quick tour"}</button>
      <button class="onboarding-prompt__dismiss" type="button" aria-label="${hi ? "परिचय बंद करें" : "Dismiss quick tour prompt"}" title="${hi ? "बंद करें" : "Dismiss"}">×</button>
    </div>
  `;
  heroActions.insertAdjacentElement("afterend", prompt);

  prompt.querySelector(".onboarding-prompt__start")?.addEventListener("click", () => {
    markWelcomeSeen();
    prompt.remove();
    openWelcomeDialog();
  });
  prompt.querySelector(".onboarding-prompt__dismiss")?.addEventListener("click", () => {
    markWelcomeSeen();
    prompt.remove();
  });
}
