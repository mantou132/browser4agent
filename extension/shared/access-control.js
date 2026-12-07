import { localStorageKeys } from './storage-keys.js';

const AUDIT_SESSION_KEY = 'audit.recentCalls.v1';
const MAX_AUDIT_ENTRIES = 50;

let memoryAuditLog = [];
let auditWriteQueue = Promise.resolve();

function enqueueAuditWrite(task) {
  const next = auditWriteQueue.then(task, task);
  auditWriteQueue = next.catch(() => {});
  return next;
}

export function normalizeDomainRules(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

export function isUrlBlocked(url, rules) {
  if (!url || !Array.isArray(rules) || !rules.length) return false;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) return false;

  for (const raw of rules) {
    const rule = raw.trim().toLowerCase();
    if (!rule || rule.startsWith('#')) continue;
    if (rule.includes('://') || rule.includes('/')) {
      try {
        if (new URLPattern(raw.trim()).test(url)) return true;
      } catch {
        // Ignore invalid URLPattern entries.
      }
      continue;
    }
    const domain = rule.startsWith('*.') ? rule.slice(2) : rule;
    if (hostname === domain || hostname.endsWith(`.${domain}`)) return true;
  }
  return false;
}

export async function getBlockedDomains() {
  const data = await chrome.storage.local.get(localStorageKeys.blockedDomains);
  const rules = data[localStorageKeys.blockedDomains];
  return Array.isArray(rules) ? rules : [];
}

export async function setBlockedDomains(rules) {
  await chrome.storage.local.set({ [localStorageKeys.blockedDomains]: rules });
}

export async function assertUrlAllowed(url) {
  if (!url) return;
  const rules = await getBlockedDomains();
  if (isUrlBlocked(url, rules)) {
    let host = url;
    try {
      host = new URL(url).hostname || url;
    } catch {}
    throw new Error(`Access to ${host} is blocked by extension domain rules`);
  }
}

export async function assertTabAllowed(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (tab?.url) await assertUrlAllowed(tab.url);
  return tab;
}

export async function getRecentToolCalls() {
  try {
    const data = await chrome.storage.session?.get(AUDIT_SESSION_KEY);
    if (Array.isArray(data?.[AUDIT_SESSION_KEY])) return data[AUDIT_SESSION_KEY];
  } catch {
    // Fallback to in-memory log when session storage is unavailable.
  }
  return memoryAuditLog;
}

export function recordToolCall({ tool, target = '', ok, error = '' }) {
  const entry = {
    time: Date.now(),
    tool,
    target,
    ok: Boolean(ok),
    ...(error ? { error: String(error).slice(0, 200) } : {}),
  };
  return enqueueAuditWrite(async () => {
    const current = await getRecentToolCalls();
    const next = [entry, ...current].slice(0, MAX_AUDIT_ENTRIES);
    memoryAuditLog = next;
    try {
      await chrome.storage.session?.set({ [AUDIT_SESSION_KEY]: next });
    } catch {
      // Best-effort session persistence.
    }
  });
}

export function clearRecentToolCalls() {
  return enqueueAuditWrite(async () => {
    memoryAuditLog = [];
    try {
      await chrome.storage.session?.remove(AUDIT_SESSION_KEY);
    } catch {}
  });
}
