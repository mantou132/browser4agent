import { debuggerDetach, ensureDebuggerAttached, setScreencastEventHandlers } from './debugger.js';
import { assertTabAllowed, assertUrlAllowed } from './shared/access-control.js';

const MIN_FRAME_INTERVAL_MS = 50;
const BOOTSTRAP_DELAY_MS = 250;

// tabId -> {
//   tabId, quality, title, url, mobile,
//   attachedByScreencast, gotFrame,
//   lastAckAt, ackTimer, bootstrapTimer,
// }
const activeTabs = new Map();
// Monotonic per-tab generation incremented on every start/stop/end so an
// in-flight `startScreencast` detects concurrent cancellation after each await.
const tabGenerations = new Map();
let nextGeneration = 0;
let activePeer = null;

function bumpGeneration(tabId) {
  const gen = ++nextGeneration;
  tabGenerations.set(tabId, gen);
  return gen;
}

function isCurrentGeneration(tabId, generation) {
  return tabGenerations.get(tabId) === generation;
}

function notifyFrame(entry, data, cssWidth, cssHeight) {
  if (!activePeer || !data) return;
  activePeer.notify('screencast_frame', {
    tabId: entry.tabId,
    data,
    ...(typeof cssWidth === 'number' && cssWidth > 0 ? { cssWidth } : {}),
    ...(typeof cssHeight === 'number' && cssHeight > 0 ? { cssHeight } : {}),
    title: entry.title || '',
    url: entry.url || '',
    mobile: entry.mobile,
  });
}

function clearTimers(entry) {
  if (entry.bootstrapTimer) {
    clearTimeout(entry.bootstrapTimer);
    entry.bootstrapTimer = null;
  }
  if (entry.ackTimer) {
    clearTimeout(entry.ackTimer);
    entry.ackTimer = null;
  }
}

function parseViewportMetrics(metrics) {
  for (const key of ['cssVisualViewport', 'visualViewport', 'cssLayoutViewport', 'layoutViewport']) {
    const vp = metrics?.[key];
    if (vp && vp.clientWidth > 0 && vp.clientHeight > 0) {
      return { cssWidth: vp.clientWidth, cssHeight: vp.clientHeight };
    }
  }
  return {};
}

async function detectMobile(entry) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: entry.tabId },
      func: () => Boolean(navigator.userAgentData?.mobile) || matchMedia('(pointer: coarse)').matches,
    });
    if (activeTabs.get(entry.tabId) === entry) {
      entry.mobile = Boolean(results?.[0]?.result);
    }
  } catch {
    // Pages that reject injection (chrome://, loading, etc.) stay desktop.
  }
}

async function captureBootstrapFrame(entry) {
  if (activeTabs.get(entry.tabId) !== entry || entry.gotFrame) return;
  try {
    const target = { tabId: entry.tabId };
    const [shot, metrics] = await Promise.all([
      chrome.debugger.sendCommand(target, 'Page.captureScreenshot', {
        format: 'jpeg',
        quality: entry.quality,
        optimizeForSpeed: true,
      }),
      chrome.debugger.sendCommand(target, 'Page.getLayoutMetrics', {}).catch(() => null),
    ]);
    if (activeTabs.get(entry.tabId) !== entry || entry.gotFrame) return;
    entry.gotFrame = true;
    const { cssWidth, cssHeight } = parseViewportMetrics(metrics);
    notifyFrame(entry, shot?.data, cssWidth, cssHeight);
  } catch {
    // Screencast frames will still arrive once the page renders.
  }
}

function scheduleAck(entry, sessionId) {
  const elapsed = Date.now() - entry.lastAckAt;
  const wait = Math.max(0, MIN_FRAME_INTERVAL_MS - elapsed);
  const sendAck = () => {
    entry.ackTimer = null;
    if (activeTabs.get(entry.tabId) !== entry) return;
    entry.lastAckAt = Date.now();
    chrome.debugger.sendCommand({ tabId: entry.tabId }, 'Page.screencastFrameAck', { sessionId }).catch(() => {});
  };
  if (entry.ackTimer) {
    clearTimeout(entry.ackTimer);
    entry.ackTimer = null;
  }
  if (wait === 0) {
    sendAck();
  } else {
    entry.ackTimer = setTimeout(sendAck, wait);
  }
}

function handleScreencastFrame(tabId, params) {
  const entry = activeTabs.get(tabId);
  if (!entry || !params) return;
  entry.gotFrame = true;
  if (entry.bootstrapTimer) {
    clearTimeout(entry.bootstrapTimer);
    entry.bootstrapTimer = null;
  }
  const meta = params.metadata || {};
  notifyFrame(entry, params.data, meta.deviceWidth, meta.deviceHeight);
  if (typeof params.sessionId === 'number') {
    scheduleAck(entry, params.sessionId);
  }
}

function endTabScreencast(tabId, error) {
  bumpGeneration(tabId);
  const entry = activeTabs.get(tabId);
  if (!entry) return;
  clearTimers(entry);
  activeTabs.delete(tabId);
  activePeer?.notify('screencast_end', { tabId, ...(error ? { error } : {}) });
}

async function attachForScreencast(tabId) {
  try {
    return await ensureDebuggerAttached(tabId);
  } catch (e) {
    const msg = e?.message || String(e);
    if (/devtools|another debugger|cannot attach/i.test(msg)) {
      throw new Error(`CONFLICT: ${msg}`);
    }
    if (/no tab with id|no target with given id|not found/i.test(msg)) {
      throw new Error(`NOT_FOUND: ${msg}`);
    }
    throw new Error(msg);
  }
}

async function cleanupTabCdp(tabId, attachedByScreencast, stopStream = true) {
  if (stopStream) {
    await chrome.debugger.sendCommand({ tabId }, 'Page.stopScreencast', {}).catch(() => {});
  }
  await chrome.debugger
    .sendCommand({ tabId }, 'Emulation.setFocusEmulationEnabled', { enabled: false })
    .catch(() => {});
  if (attachedByScreencast) {
    await debuggerDetach(tabId).catch(() => {});
  }
}

async function startScreencast({ tabId, maxWidth = 800, maxHeight = 800, quality = 70 }) {
  if (!chrome.debugger) {
    throw new Error('UNSUPPORTED: chrome.debugger is not available in this browser');
  }
  if (typeof tabId !== 'number') {
    throw new Error('NOT_FOUND: tabId is required');
  }

  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch {
    throw new Error(`NOT_FOUND: Browser tab ${tabId} is closed`);
  }
  if (!tab) {
    throw new Error(`NOT_FOUND: Browser tab ${tabId} is closed`);
  }
  await assertTabAllowed(tabId);

  const existing = activeTabs.get(tabId);
  if (existing) {
    existing.title = tab.title || existing.title;
    existing.url = tab.url || existing.url;
    return { ok: true };
  }

  const generation = bumpGeneration(tabId);

  // Wake discarded tabs without blocking on full page load.
  if (tab.discarded) {
    chrome.tabs.reload(tabId).catch(() => {});
  }
  // Thaw frozen tabs in collapsed tab groups (e.g. quiet B4A group) so the
  // compositor can paint frames without activating or focusing the tab.
  if (tab.frozen && chrome.tabGroups && tab.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE) {
    await chrome.tabGroups.update(tab.groupId, { collapsed: false }).catch(() => {});
    if (!isCurrentGeneration(tabId, generation)) {
      return { ok: false };
    }
  }

  const attachedByScreencast = await attachForScreencast(tabId);

  if (!isCurrentGeneration(tabId, generation)) {
    if (attachedByScreencast) {
      await debuggerDetach(tabId).catch(() => {});
    }
    return { ok: false };
  }

  const entry = {
    tabId,
    quality,
    title: tab.title || '',
    url: tab.url || '',
    mobile: false,
    attachedByScreencast,
    gotFrame: false,
    lastAckAt: 0,
    ackTimer: null,
    bootstrapTimer: null,
  };
  activeTabs.set(tabId, entry);

  try {
    // Emulate focus so hidden/background/locked-screen tabs still commit
    // compositor frames for `Page.startScreencast` instead of stalling after
    // the initial frame.
    await chrome.debugger
      .sendCommand({ tabId }, 'Emulation.setFocusEmulationEnabled', { enabled: true })
      .catch(() => {});
    await chrome.debugger.sendCommand({ tabId }, 'Page.startScreencast', {
      format: 'jpeg',
      quality,
      maxWidth,
      maxHeight,
      everyNthFrame: 1,
    });
  } catch (e) {
    if (activeTabs.get(tabId) === entry) {
      activeTabs.delete(tabId);
    }
    await cleanupTabCdp(tabId, attachedByScreencast, false);
    throw new Error(e?.message || String(e));
  }

  if (!isCurrentGeneration(tabId, generation) || activeTabs.get(tabId) !== entry) {
    if (activeTabs.get(tabId) === entry) {
      activeTabs.delete(tabId);
    }
    await cleanupTabCdp(tabId, attachedByScreencast, true);
    return { ok: false };
  }

  entry.bootstrapTimer = setTimeout(() => captureBootstrapFrame(entry), BOOTSTRAP_DELAY_MS);
  detectMobile(entry);
  return { ok: true };
}

async function stopScreencast(tabId) {
  bumpGeneration(tabId);
  const entry = activeTabs.get(tabId);
  if (!entry) return;
  clearTimers(entry);
  activeTabs.delete(tabId);
  await cleanupTabCdp(tabId, entry.attachedByScreencast, true);
}

export async function stopAllScreencasts() {
  const tabIds = Array.from(new Set([...activeTabs.keys(), ...tabGenerations.keys()]));
  await Promise.all(tabIds.map((tabId) => stopScreencast(tabId)));
  tabGenerations.clear();
}

async function dispatchScreencastInput({ tabId, action, x, y }) {
  if (!chrome.debugger) {
    throw new Error('UNSUPPORTED: chrome.debugger is not available in this browser');
  }
  if (action !== 'tap') {
    throw new Error(`Unsupported screencast input action: ${action}`);
  }
  await assertTabAllowed(tabId);
  const attachedByInput = await attachForScreencast(tabId);
  const target = { tabId };
  try {
    // Skip `mouseMoved`: on hidden/background/locked-screen tabs Chromium
    // defers mousemove acks until the 5s InputRouter fallback timeout, whereas
    // `mousePressed` + `mouseReleased` carry (x, y) and dispatch immediately.
    await chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button: 'left',
      buttons: 1,
      clickCount: 1,
    });
    await chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button: 'left',
      buttons: 0,
      clickCount: 1,
    });
    return { ok: true };
  } finally {
    if (attachedByInput && !activeTabs.has(tabId)) {
      await debuggerDetach(tabId).catch(() => {});
    }
  }
}

export function setupScreencast(peer) {
  activePeer = peer;
  setScreencastEventHandlers({
    onFrame: handleScreencastFrame,
    onDetach: (tabId, reason) => endTabScreencast(tabId, `Debugger detached (${reason || 'detached'})`),
  });

  peer.handle('screencast_start', (p) => startScreencast(p || {}));
  peer.handle('screencast_input', (p) => dispatchScreencastInput(p || {}));
  peer.onNotify('screencast_stop', (p) => {
    if (typeof p?.tabId === 'number') {
      stopScreencast(p.tabId).catch(() => {});
    }
  });

  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    const entry = activeTabs.get(tabId);
    if (!entry) return;
    if (typeof changeInfo.title === 'string') entry.title = changeInfo.title;
    else if (tab?.title) entry.title = tab.title;
    const nextUrl = typeof changeInfo.url === 'string' ? changeInfo.url : tab?.url;
    if (typeof nextUrl === 'string' && nextUrl !== entry.url) {
      entry.url = nextUrl;
      assertUrlAllowed(nextUrl).catch((err) => {
        if (activeTabs.get(tabId) !== entry) return;
        endTabScreencast(tabId, err?.message || 'Navigation to blocked domain');
        cleanupTabCdp(tabId, entry.attachedByScreencast, true);
      });
    }
  });

  chrome.tabs.onRemoved.addListener((tabId) => {
    endTabScreencast(tabId, `Browser tab ${tabId} was closed`);
    tabGenerations.delete(tabId);
  });
}
