const COOLDOWN_MS = 8_000;

// Monotonic across tab state resets (clear / disconnect) so a freshly created state
// can never produce a lower gen than an existing controller still mounted on the page.
let nextGen = 0;

// tabId -> { inFlight: number, cooldownUntil: number, hiddenCount: number, gen: number }
const tabStates = new Map();

// Self-contained function executed in the tab's ISOLATED world (exempt from page CSP
// because it uses only CSSOM style properties and the Web Animations API).
function applyIndicatorInPage(action) {
  const KEY = '__b4aPageIndicator';
  const GRADIENT =
    'conic-gradient(from 0deg, #38bdf8 0%, #3b82f6 18%, #6366f1 38%, #8b5cf6 56%, #6366f1 74%, #06b6d4 88%, #38bdf8 100%)';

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
  if (!ctrl?.host.isConnected) {
    existing?.destroy();

    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.setAttribute('inert', '');
    Object.assign(host.style, {
      all: 'initial',
      display: 'block',
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '2147483647',
    });

    const shadow = host.attachShadow({ mode: 'closed' });

    const root = document.createElement('div');
    Object.assign(root.style, {
      position: 'fixed',
      inset: '0',
      overflow: 'hidden',
      pointerEvents: 'none',
      opacity: '0',
      transition: 'opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)',
    });

    const createMaskedRing = (thicknessPx, blurPx) => {
      const mask = document.createElement('div');
      Object.assign(mask.style, {
        position: 'absolute',
        inset: '0',
        padding: `${thicknessPx}px`,
        boxSizing: 'border-box',
        pointerEvents: 'none',
        maskImage: 'linear-gradient(#fff 0 0), linear-gradient(#fff 0 0)',
        maskOrigin: 'content-box, border-box',
        maskClip: 'content-box, border-box',
        maskComposite: 'exclude',
        webkitMaskImage: 'linear-gradient(#fff 0 0), linear-gradient(#fff 0 0)',
        webkitMaskOrigin: 'content-box, border-box',
        webkitMaskClip: 'content-box, border-box',
        webkitMaskComposite: 'xor',
      });

      const spinner = document.createElement('div');
      Object.assign(spinner.style, {
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: '150vmax',
        height: '150vmax',
        marginLeft: '-75vmax',
        marginTop: '-75vmax',
        background: GRADIENT,
        willChange: 'transform',
        pointerEvents: 'none',
      });
      mask.append(spinner);

      if (!blurPx) return { el: mask, spinner };
      // Apply blur on a wrapper outside the mask so the inner edge feathers softly
      // instead of being hard-clipped by mask-composite.
      const wrap = document.createElement('div');
      Object.assign(wrap.style, {
        position: 'absolute',
        inset: '0',
        pointerEvents: 'none',
        filter: `blur(${blurPx}px)`,
      });
      wrap.append(mask);
      return { el: wrap, spinner };
    };

    // Soft ambient bloom + crisp luminous perimeter rim, sharing synchronized rotation.
    const bloom = createMaskedRing(14, 18);
    const rim = createMaskedRing(3, 0);
    Object.assign(bloom.el.style, {
      opacity: '0.8',
      transition: 'opacity 360ms ease',
    });

    // Subtle inner shadow reinforcement for bright white pages.
    const innerGlow = document.createElement('div');
    Object.assign(innerGlow.style, {
      position: 'absolute',
      inset: '0',
      pointerEvents: 'none',
      boxShadow: 'inset 0 0 28px 2px rgba(99, 102, 241, 0.28), inset 0 0 8px rgba(56, 189, 248, 0.25)',
      transition: 'opacity 360ms ease',
    });

    root.append(bloom.el, innerGlow, rim.el);
    shadow.append(root);
    (document.documentElement || document.body)?.append(host);

    const spinKeyframes = [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }];
    const spinOpts = { duration: 3600, iterations: Infinity, easing: 'linear' };
    const bloomSpin =
      typeof bloom.spinner.animate === 'function' ? bloom.spinner.animate(spinKeyframes, spinOpts) : null;
    const rimSpin = typeof rim.spinner.animate === 'function' ? rim.spinner.animate(spinKeyframes, spinOpts) : null;

    let breatheAnim = null;
    let cooldownTimer = null;
    let removeTimer = null;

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

    const setSpinRate = (rate) => {
      if (bloomSpin) bloomSpin.playbackRate = rate;
      if (rimSpin) rimSpin.playbackRate = rate;
    };

    const startBreathe = (minOpacity, maxOpacity, duration) => {
      if (breatheAnim) breatheAnim.cancel();
      if (typeof bloom.el.animate === 'function') {
        breatheAnim = bloom.el.animate([{ opacity: minOpacity }, { opacity: maxOpacity }, { opacity: minOpacity }], {
          duration,
          iterations: Infinity,
          easing: 'ease-in-out',
        });
      }
    };

    ctrl = {
      host,
      gen: 0,
      setHidden(hidden) {
        host.style.display = hidden ? 'none' : 'block';
      },
      setActive(gen) {
        if (gen != null) ctrl.gen = gen;
        clearTimers();
        setSpinRate(1);
        startBreathe(0.55, 1, 2000);
        innerGlow.style.opacity = '1';
        requestAnimationFrame(() => {
          root.style.opacity = '1';
        });
      },
      setCooldown(cooldownMs, gen) {
        if (gen != null) ctrl.gen = gen;
        clearTimers();
        setSpinRate(0.45);
        startBreathe(0.35, 0.72, 3200);
        innerGlow.style.opacity = '0.65';
        requestAnimationFrame(() => {
          root.style.opacity = '0.85';
        });
        cooldownTimer = setTimeout(
          () => {
            cooldownTimer = null;
            ctrl.fadeOut();
          },
          Math.max(0, cooldownMs),
        );
      },
      fadeOut() {
        clearTimers();
        root.style.opacity = '0';
        removeTimer = setTimeout(() => ctrl.destroy(), 340);
      },
      destroy() {
        clearTimers();
        if (breatheAnim) {
          breatheAnim.cancel();
          breatheAnim = null;
        }
        bloomSpin?.cancel();
        rimSpin?.cancel();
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
  state.gen = ++nextGen;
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

export async function withTabIndicator(tabId, fn) {
  beginTabIndicator(tabId);
  try {
    return await fn();
  } finally {
    endTabIndicator(tabId);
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
