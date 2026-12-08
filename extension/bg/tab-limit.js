const lastOperatedAt = new Map();

let maxTabs = null;
let trimmingTabs = false;
let trimAgain = false;

export function touchTab(tabId) {
  if (typeof tabId === 'number') {
    lastOperatedAt.set(tabId, Date.now());
  }
}

function lastActivity(tab) {
  return Math.max(lastOperatedAt.get(tab.id) ?? 0, tab.lastAccessed ?? 0);
}

async function enforceTabLimit(protectedTabId) {
  if (!maxTabs) return;
  if (trimmingTabs) {
    trimAgain = true;
    return;
  }
  trimmingTabs = true;
  try {
    do {
      trimAgain = false;
      const tabs = await chrome.tabs.query({});
      const excess = tabs.length - maxTabs;
      if (excess <= 0) break;
      const candidates = tabs
        .filter((tab) => tab.id != null && tab.id !== protectedTabId && !tab.active && !tab.pinned)
        .sort((a, b) => lastActivity(a) - lastActivity(b));
      const toClose = candidates.slice(0, excess).map((tab) => tab.id);
      if (toClose.length) {
        await chrome.tabs.remove(toClose).catch(() => {});
      }
    } while (trimAgain);
  } finally {
    trimmingTabs = false;
  }
}

export function setTabLimit(limit) {
  maxTabs = Number.isInteger(limit) && limit > 0 ? limit : null;
  if (maxTabs) {
    enforceTabLimit().catch((e) => console.error('Failed to enforce tab limit:', e));
  }
}

export function setupTabLimit() {
  chrome.tabs.onCreated.addListener((tab) => {
    touchTab(tab.id);
    if (maxTabs) {
      enforceTabLimit(tab.id).catch((e) => console.error('Failed to enforce tab limit:', e));
    }
  });
  chrome.tabs.onActivated.addListener(({ tabId }) => {
    touchTab(tabId);
  });
  chrome.tabs.onRemoved.addListener((tabId) => {
    lastOperatedAt.delete(tabId);
  });
}
