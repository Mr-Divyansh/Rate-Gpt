import { getLang, onLangChange } from "./i18n.js";

const form = document.querySelector("#contactForm");
const status = document.querySelector("#formStatus");
const submit = document.querySelector("#contactSubmit");
const email = document.querySelector("#contactEmail");
const phone = document.querySelector("#contactPhone");
const contactMethodError = document.querySelector("#contactMethodError");
const consent = document.querySelector("#contactConsent");
const WEB3FORMS_ACCESS_KEY = import.meta.env.VITE_WEB3FORMS_ACCESS_KEY?.trim() ?? "";

function contactMethodMessage() {
  return getLang() === "hi"
    ? "कृपया जवाब देने के लिए ईमेल पता या फोन नंबर दें।"
    : "Add an email address or phone number so we know how to reply.";
}

function clearContactMethodError() {
  if (!email || !phone || !contactMethodError) return;
  contactMethodError.hidden = true;
  contactMethodError.textContent = "";
  for (const field of [email, phone]) {
    field.removeAttribute("aria-invalid");
    field.setAttribute("aria-describedby", "contactMethodHint");
  }
}

function showContactMethodError() {
  if (!email || !phone || !contactMethodError) return;
  contactMethodError.textContent = contactMethodMessage();
  contactMethodError.hidden = false;
  for (const field of [email, phone]) {
    field.setAttribute("aria-invalid", "true");
    field.setAttribute("aria-describedby", "contactMethodHint contactMethodError");
  }
}

function localize() {
  const lang = getLang();
  document.querySelectorAll("[data-en][data-hi]").forEach((el) => {
    const value = el.dataset[lang === "hi" ? "hi" : "en"];
    if (el.id === "contactConsentText") el.innerHTML = value;
    else el.textContent = value;
  });
  document.documentElement.lang = lang;
  const skip = document.querySelector(".skip-link");
  if (skip) skip.textContent = lang === "hi" ? "मुख्य सामग्री पर जाएँ" : "Skip to main content";
  if (status) status.textContent = "";
  if (contactMethodError && !contactMethodError.hidden) contactMethodError.textContent = contactMethodMessage();
}

localize();
onLangChange(localize);

email?.addEventListener("input", () => {
  if (email.value.trim() || phone?.value.trim()) clearContactMethodError();
});
phone?.addEventListener("input", () => {
  if (email?.value.trim() || phone.value.trim()) clearContactMethodError();
});

if (form) {
  // Web3Forms access keys are public form identifiers. Their standard API is
  // intended for browser submissions; server-side calls require Pro + IP safelisting.
  form.action = "https://api.web3forms.com/submit";
  const accessKeyInput = form.querySelector('input[name="access_key"]') || document.createElement("input");
  accessKeyInput.type = "hidden";
  accessKeyInput.name = "access_key";
  accessKeyInput.value = WEB3FORMS_ACCESS_KEY;
  if (!accessKeyInput.isConnected) form.append(accessKeyInput);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const lang = getLang();

    if (!email.value.trim() && !phone.value.trim()) {
      showContactMethodError();
      status.textContent = "";
      email.focus();
      return;
    }

    if (!form.reportValidity()) return;
    if (!consent?.checked) return;

    if (!WEB3FORMS_ACCESS_KEY) {
      status.textContent = lang === "hi"
        ? "संपर्क फ़ॉर्म अभी उपलब्ध नहीं है। कृपया बाद में कोशिश करें।"
        : "The contact form is not configured yet. Please try again later.";
      return;
    }

    submit.disabled = true;
    submit.textContent = lang === "hi" ? "भेजा जा रहा है…" : "Sending…";
    status.textContent = "";

    try {
      const formData = new FormData(form);
      formData.set("subject", "New Rate-GPT Contact Request");
      formData.set("from_name", "Rate-GPT Contact Form");
      formData.set("botcheck", formData.get("botcheck") || "");

      const response = await fetch(form.action, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: formData,
      });
      const result = await response.json();
      if (!response.ok || result?.success !== true) {
        throw new Error(result?.message || "Submission failed");
      }

      status.textContent = lang === "hi"
        ? "आपका संदेश भेज दिया गया है। धन्यवाद!"
        : "Your message has been sent. Thank you!";
      form.reset();
      clearContactMethodError();
    } catch {
      status.textContent = lang === "hi"
        ? "संदेश नहीं भेजा जा सका। कृपया कुछ देर बाद फिर कोशिश करें।"
        : "We couldn’t send your message. Please try again in a moment.";
    } finally {
      submit.disabled = false;
      submit.textContent = lang === "hi" ? "संदेश भेजें" : "Send message";
    }
  });
}
