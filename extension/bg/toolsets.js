import { loadToolset } from '../shared/loader.js';
import { getToolConfig, persist } from '../shared/tool-store.js';
import { getToolsetId } from '../shared/toolsets.js';

const COMMON_TOOLSET_URL = chrome.runtime.getURL('toolsets/common.json');
const AUTO_UPDATE_ALARM = 'toolset-auto-update';

export async function subscribeCommonToolset() {
  const { meta, tools } = await loadToolset(COMMON_TOOLSET_URL);
  const { toolsets } = await getToolConfig();
  const id = getToolsetId(COMMON_TOOLSET_URL);
  if (toolsets.some((toolset) => toolset.id === id)) return;
  await persist({
    toolsets: [...toolsets, { ...meta, id, url: COMMON_TOOLSET_URL, type: 'official', enabled: true, tools }],
  });
}

export async function refreshToolsets(shouldRefresh) {
  const { toolsets } = await getToolConfig();
  const loaded = new Map();
  for (const ts of toolsets.filter(shouldRefresh)) {
    try {
      loaded.set(ts.id, await loadToolset(ts.url));
    } catch (e) {
      console.error(`Failed to refresh toolset ${ts.name}:`, e);
    }
  }
  if (!loaded.size) return;

  // Re-read after the slow fetches so edits made meanwhile (toggles, removals) aren't overwritten.
  const latest = (await getToolConfig()).toolsets;
  let changed = false;
  const next = latest.map((ts) => {
    if (!loaded.has(ts.id)) return ts;
    const { meta, tools } = loaded.get(ts.id);
    const updated = { ...ts, ...meta, tools };
    if (JSON.stringify(updated) === JSON.stringify(ts)) return ts;
    changed = true;
    return updated;
  });
  if (changed) await persist({ toolsets: next });
}

const refreshAutoUpdateToolsets = () => refreshToolsets((ts) => ts.autoUpdate);

export function setupToolsetAutoUpdate() {
  // Creating unconditionally would restart the period on every service worker wake-up.
  chrome.alarms.get(AUTO_UPDATE_ALARM).then((alarm) => {
    if (!alarm) chrome.alarms.create(AUTO_UPDATE_ALARM, { periodInMinutes: 24 * 60 });
  });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === AUTO_UPDATE_ALARM) refreshAutoUpdateToolsets();
  });
  chrome.runtime.onStartup.addListener(refreshAutoUpdateToolsets);
}
