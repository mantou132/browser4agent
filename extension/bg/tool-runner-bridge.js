export async function openToolRunner(tabId, payload) {
  // ISOLATED-world bridge so the MAIN-world Gem element can invoke background execute_tab_tool.
  await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      if (globalThis.__b4aRunnerBridge) return;
      globalThis.__b4aRunnerBridge = true;
      window.addEventListener('b4a-runner-run', async (e) => {
        const { id, tabId, toolsetId, toolName, args } = e.detail || {};
        let res;
        try {
          res = await chrome.runtime.sendMessage({
            type: 'execute_tab_tool',
            tabId,
            toolsetId,
            toolName,
            args,
          });
        } catch (err) {
          res = { ok: false, error: err?.message || String(err) };
        }
        window.dispatchEvent(new CustomEvent('b4a-runner-result', { detail: { id, res } }));
      });
    },
  });

  // Chrome's ISOLATED world lacks `customElements`, so mount the Gem element in MAIN world.
  const [{ result: loaded } = {}] = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: () => typeof globalThis.__b4aOpenToolRunner === 'function',
  });
  if (!loaded) {
    await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      files: ['tool-runner.js'],
    });
  }
  await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: (data) => globalThis.__b4aOpenToolRunner?.(data),
    args: [{ ...payload, tabId }],
  });
}
