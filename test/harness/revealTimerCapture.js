/**
 * Harness-only: defer CoreFreeRevealTransition completion timers for owner-transition tests.
 */
(function captureRevealTimers() {
  const pending = [];
  const originalSetTimeout = window.setTimeout.bind(window);
  window.__m55HarnessCaptureRevealTimers = false;
  window.__m55HarnessPendingRevealCallbacks = pending;
  window.setTimeout = function capture(handler, timeout, ...args) {
  const delayMs = typeof timeout === 'number' ? timeout : 0;
  if (
    window.__m55HarnessCaptureRevealTimers &&
    typeof handler === 'function' &&
    delayMs <= 750
  ) {
      pending.push(handler);
      return pending.length;
    }
    return originalSetTimeout(handler, timeout, ...args);
  };
})();