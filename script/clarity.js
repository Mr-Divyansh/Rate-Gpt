(function (window, document) {
  "use strict";

  // Respect explicit privacy signals, and stay out of Europe: Microsoft requires visitor consent for
  // Clarity in the EEA, UK and Switzerland and this site has no consent banner. A browser time zone
  // is only a heuristic, so this is a precaution and not a substitute for a consent platform.
  function analyticsAllowed() {
    try {
      var nav = window.navigator || {};
      if (nav.globalPrivacyControl === true) return false;
      if (nav.doNotTrack === "1" || window.doNotTrack === "1") return false;
      var zone = (window.Intl && Intl.DateTimeFormat().resolvedOptions().timeZone) || "";
      if (/^(Europe|Atlantic)\//.test(zone)) return false;
    } catch (error) {
      // If the signals cannot be read, behave as before.
    }
    return true;
  }
  if (!analyticsAllowed()) return;

  var projectId = "zjvhmkh7zd";
  var clarity = window.clarity = window.clarity || function () {
    (clarity.q = clarity.q || []).push(arguments);
  };
  var script = document.createElement("script");
  script.async = true;
  script.src = "https://www.clarity.ms/tag/" + projectId;

  var firstScript = document.getElementsByTagName("script")[0];
  if (firstScript && firstScript.parentNode) {
    firstScript.parentNode.insertBefore(script, firstScript);
  } else {
    document.head.appendChild(script);
  }
})(window, document);
