const COOLDOWN_MS = 8_000;

// tabId -> { inFlight: number, cooldownUntil: number, hiddenCount: number, gen: number }
const tabStates = new Map();

// Self-contained function executed in the tab's ISOLATED world (exempt from page CSP
// when using CSSOM style properties and Web Animations API).
function applyIndicatorInPage(action) {
  const KEY = '__b4aPageIndicator';

  const existing = globalThis[KEY];
  if (action.mode === 'clear') {
    if (existing && (action.gen == null || action.gen >= existing.gen)) {
      existing.destroy();
    }
    return;
  }
  if (action.mode === 'visibility') {
    if (!existing) return;
    existing.setHidden(Boolean(action.hidden));
    if (action.hidden && document.visibilityState === 'visible') {
      return new Promise((resolve) => {
        const timer = setTimeout(resolve, 60);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            clearTimeout(timer);
            resolve();
          }),
        );
      });
    }
    return;
  }

  if (existing && action.gen != null && action.gen < existing.gen) return;

  let ctrl = existing;
  if (!ctrl || !ctrl.host.isConnected) {
    existing?.destroy();
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.setAttribute('inert', '');
    Object.assign(host.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '2147483647',
      margin: '0',
      padding: '0',
      border: '0',
      background: 'transparent',
    });

    const shadow = host.attachShadow({ mode: 'closed' });
    const frame = document.createElement('div');
    Object.assign(frame.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      boxSizing: 'border-box',
      opacity: '0',
      transition: 'opacity 220ms ease, box-shadow 260ms ease',
      boxShadow:
        'inset 0 0 0 2px rgba(99, 102, 241, 0.9), inset 0 0 18px 2px rgba(99, 102, 241, 0.55), inset 0 0 36px rgba(56, 189, 248, 0.28)',
    });
    shadow.append(frame);
    (document.documentElement || document.body)?.append(host);

    let cooldownTimer = null;
    let removeTimer = null;
    let pulseAnim = null;

    const clearTimers = () => {
      if (cooldownTimer != null) {
        clearTimeout(cooldownTimer);
        cooldownTimer = null;
      }
      if (removeTimer != null) {
        clearTimeout(removeTimer);
        removeTimer = null;
      }
    };

    const stopPulse = () => {
      if (pulseAnim) {
        pulseAnim.cancel();
        pulseAnim = null;
      }
    };

    ctrl = {
      host,
      gen: 0,
      setHidden(hidden) {
        host.style.display = hidden ? 'none' : '';
      },
      setActive(gen) {
        if (gen != null) ctrl.gen = gen;
        clearTimers();
        frame.style.boxShadow =
          'inset 0 0 0 2px rgba(99, 102, 241, 0.92), inset 0 0 18px 2px rgba(99, 102, 241, 0.58), inset 0 0 38px rgba(56, 189, 248, 0.3)';
        frame.style.opacity = '1';
        if (!pulseAnim && typeof frame.animate === 'function') {
          pulseAnim = frame.animate(
            [
              {
                boxShadow:
                  'inset 0 0 0 2px rgba(99, 102, 241, 0.72), inset 0 0 12px 1px rgba(99, 102, 241, 0.35), inset 0 0 24px rgba(56, 189, 248, 0.18)',
              },
              {
                boxShadow:
                  'inset 0 0 0 3px rgba(99, 102, 241, 0.98), inset 0 0 24px 3px rgba(99, 102, 241, 0.65), inset 0 0 44px rgba(56, 189, 248, 0.35)',
              },
              {
                boxShadow:
                  'inset 0 0 0 2px rgba(99, 102, 241, 0.72), inset 0 0 12px 1px rgba(99, 102, 241, 0.35), inset 0 0 24px rgba(56, 189, 248, 0.18)',
              },
            ],
            { duration: 1800, iterations: Infinity, easing: 'ease-in-out' },
          );
        }
      },
      setCooldown(cooldownMs, gen) {
        if (gen != null) ctrl.gen = gen;
        clearTimers();
        stopPulse();
        frame.style.boxShadow =
          'inset 0 0 0 2px rgba(99, 102, 241, 0.55), inset 0 0 12px rgba(99, 102, 241, 0.25)';
        frame.style.opacity = '0.75';
        cooldownTimer = setTimeout(() => {
          cooldownTimer = null;
          ctrl.fadeOut();
        }, Math.max(0, cooldownMs));
      },
      fadeOut() {
        clearTimers();
        stopPulse();
        frame.style.opacity = '0';
        removeTimer = setTimeout(() => ctrl.destroy(), 260);
      },
      destroy() {
        clearTimers();
        stopPulse();
        host.remove();
        if (globalThis[KEY] === ctrl) delete globalThis[KEY];
      },
    };
    globalThis[KEY] = ctrl;
  }

  ctrl.setHidden(Boolean(action.hidden));
  if (action.mode === 'active') {
    ctrl.setActive(action.gen);
  } else if (action.mode === 'cooldown') {
    ctrl.setCooldown(action.cooldownMs ?? 8_000, action.gen);
  }
}

function sendIndicatorAction(tabId, action) {
  return chrome.scripting
    .executeScript({
      target: { tabId },
      func: applyIndicatorInPage,
      args: [action],
    })
    .catch(() => {});
}

export function beginTabIndicator(tabId) {
  if (typeof tabId !== 'number') return;
  let state = tabStates.get(tabId);
  if (!state) {
    state = { inFlight: 0, cooldownUntil: 0, hiddenCount: 0, gen: 0 };
    tabStates.set(tabId, state);
  }
  state.inFlight += 1;
  state.cooldownUntil = 0;
  state.gen += 1;
  sendIndicatorAction(tabId, { mode: 'active', gen: state.gen, hidden: state.hiddenCount > 0 });
}

export function endTabIndicator(tabId) {
  if (typeof tabId !== 'number') return;
  const state = tabStates.get(tabId);
  if (!state) return;
  state.inFlight = Math.max(0, state.inFlight - 1);
  if (state.inFlight === 0) {
    state.cooldownUntil = Date.now() + COOLDOWN_MS;
    sendIndicatorAction(tabId, {
      mode: 'cooldown',
      cooldownMs: COOLDOWN_MS,
      gen: state.gen,
      hidden: state.hiddenCount > 0,
    });
  }
}

export function clearTabIndicatorIfIdle(tabId) {
  if (typeof tabId !== 'number') return;
  const state = tabStates.get(tabId);
  if (!state || state.inFlight > 0) return;
  const gen = state.gen;
  tabStates.delete(tabId);
  sendIndicatorAction(tabId, { mode: 'clear', gen });
}

export function clearAllPageIndicators() {
  for (const [tabId, state] of [...tabStates.entries()]) {
    tabStates.delete(tabId);
    sendIndicatorAction(tabId, { mode: 'clear', gen: state.gen });
  }
}

export async function withPageIndicatorHidden(tabId, fn) {
  const state = tabStates.get(tabId);
  if (!state || (state.inFlight === 0 && Date.now() >= state.cooldownUntil)) {
    return fn();
  }
  state.hiddenCount += 1;
  if (state.hiddenCount === 1) {
    await sendIndicatorAction(tabId, { mode: 'visibility', hidden: true });
  }
  try {
    return await fn();
  } finally {
    state.hiddenCount = Math.max(0, state.hiddenCount - 1);
    if (state.hiddenCount === 0 && tabStates.has(tabId)) {
      await sendIndicatorAction(tabId, { mode: 'visibility', hidden: false });
    }
  }
}

export function setupPageIndicator() {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status !== 'complete') return;
    const state = tabStates.get(tabId);
    if (!state) return;
    if (state.inFlight > 0) {
      sendIndicatorAction(tabId, { mode: 'active', gen: state.gen, hidden: state.hiddenCount > 0 });
      return;
    }
    const remaining = state.cooldownUntil - Date.now();
    if (remaining > 0) {
      sendIndicatorAction(tabId, {
        mode: 'cooldown',
        cooldownMs: remaining,
        gen: state.gen,
        hidden: state.hiddenCount > 0,
      });
    } else {
      tabStates.delete(tabId);
    }
  });

  chrome.tabs.onRemoved.addListener((tabId) => {
    tabStates.delete(tabId);
  });
}
