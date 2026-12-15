/*
 * A signal that aborts after `timeoutMs` or when `callerSignal` aborts.
 * Uses AbortSignal.timeout()/any() where they exist and falls back to a manual
 * AbortController on older Android WebViews and Safari (Chrome < 116, Safari < 17.4),
 * where calling them throws and would break every request on the page.
 * Call cleanup() when the request has finished.
 */
export function linkedTimeoutSignal(callerSignal, timeoutMs) {
  if (
    typeof AbortSignal !== "undefined"
    && typeof AbortSignal.timeout === "function"
    && typeof AbortSignal.any === "function"
  ) {
    const timeout = AbortSignal.timeout(timeoutMs);
    return { signal: callerSignal ? AbortSignal.any([callerSignal, timeout]) : timeout, cleanup() {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const forward = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) controller.abort();
    else callerSignal.addEventListener("abort", forward, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup() {
      clearTimeout(timer);
      callerSignal?.removeEventListener?.("abort", forward);
    },
  };
}
