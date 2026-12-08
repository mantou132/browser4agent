import { Toast } from 'duoyun-ui/elements/toast';
import { openExtensionPage } from '@/shared/tabs.js';
import { setPageI18n, t } from '../shared/i18n.js';
import { initStore, isToolEnabled, setToolEnabled, toolStore } from '../shared/tool-store.js';

setPageI18n();

const WEBMCP_TOOLSET_ID = 'webmcp';

@customElement('agent-popup-page')
@connectStore(toolStore)
class AgentPopupPageElement extends GemElement {
  #s = createState({
    tab: null,
    ready: false,
    hostStatus: 'disconnected',
    takingOver: false,
    takeoverError: '',
    webmcpTools: [],
  });
  #initial = (name) => ((name || '').trim()[0] || '?').toUpperCase();

  @mounted()
  #boot = () => {
    const onMessage = (msg) => {
      if (msg?.type === 'host_status_changed') {
        this.#s({ hostStatus: msg.status || 'disconnected', takeoverError: '' });
      }
    };
    chrome.runtime.onMessage.addListener(onMessage);

    Promise.all([
      initStore(),
      chrome.tabs.query({ active: true, currentWindow: true }),
      chrome.runtime.sendMessage({ type: 'get_host_status' }).catch(() => null),
    ]).then(async ([, [tab], host]) => {
      const webmcp = tab?.id
        ? await chrome.runtime.sendMessage({ type: 'get_webmcp_tools', tabId: tab.id }).catch(() => null)
        : null;
      this.#s({
        tab,
        hostStatus: host?.status || 'disconnected',
        webmcpTools: webmcp?.tools || [],
        ready: true,
      });
    });

    return () => chrome.runtime.onMessage.removeListener(onMessage);
  };

  #openOptions = async () => {
    await openExtensionPage('options/index.html');
    window.close();
  };

  #copyTabId = async () => {
    const tabId = this.#s.tab?.id;
    if (tabId == null) return;
    await navigator.clipboard.writeText(String(tabId));
    Toast.open('success', t('copied'));
  };

  #takeover = async () => {
    if (this.#s.takingOver) return;
    this.#s({ takingOver: true, takeoverError: '' });
    try {
      const res = await chrome.runtime.sendMessage({ type: 'takeover' });
      this.#s({
        takingOver: false,
        hostStatus: res?.status || this.#s.hostStatus,
        takeoverError: res?.ok ? '' : res?.error || t('takeOverFailed'),
      });
    } catch (e) {
      this.#s({ takingOver: false, takeoverError: e?.message || t('takeOverFailed') });
    }
  };

  #toggleTool = (toolsetId, toolName, e) => {
    e.stopPropagation();
    setToolEnabled(toolsetId, toolName, e.detail);
  };

  #openRunner = async ({ toolsetId, toolsetName, tool, isWebmcp }) => {
    const tabId = this.#s.tab?.id;
    if (!tabId) return;
    const res = await chrome.runtime.sendMessage({
      type: 'open_tool_runner',
      tabId,
      payload: {
        toolsetId,
        toolsetName,
        isWebmcp,
        tool: {
          name: tool.name,
          description: tool.description || '',
          inputSchema: tool.inputSchema || { type: 'object', properties: {} },
        },
        labels: {
          close: t('close'),
          runTool: t('runTool'),
          running: t('running'),
          runToolFailed: t('runToolFailed'),
          missingRequiredParam: t('missingRequiredParam', '$NAME$'),
          result: t('toolResult'),
          copy: t('copy'),
          copied: t('copied'),
        },
      },
    });
    if (res?.ok) {
      window.close();
    } else if (res?.error) {
      Toast.open('error', res.error);
    }
  };

  #matched() {
    const url = this.#s.tab?.url || '';
    const out = [];
    for (const ts of toolStore.toolsets) {
      if (!ts.enabled) continue;
      for (const tool of ts.tools || []) {
        if (new URLPattern(tool.pattern).test(url)) {
          out.push({ toolsetId: ts.id, toolsetName: ts.name, tool, isWebmcp: false });
        }
      }
    }
    return out;
  }

  #statusLabel() {
    switch (this.#s.hostStatus) {
      case 'active':
        return t('hostStatusActive');
      case 'standby':
        return t('hostStatusStandby');
      default:
        return t('hostStatusDisconnected');
    }
  }

  #renderToolItem = (item) => {
    const { toolsetId, toolsetName, tool, isWebmcp } = item;
    return html`
      <div
        class="flex items-center gap-2.5 py-2 px-1.5 rounded-sm cursor-pointer hover:bg-bg-hover"
        @click=${() => this.#openRunner(item)}
      >
        <dy-avatar square>${this.#initial(tool.name)}</dy-avatar>
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-sm font-medium text-highlight truncate" title=${`${tool.name} · ${toolsetName}`}>
              ${tool.name}
            </span>
            <dy-tag v-if=${isWebmcp} small color="informative" class="shrink-0">WebMCP</dy-tag>
          </div>
          <div class="text-xs text-describe truncate mt-0.5">${toolsetName} · ${tool.description || '—'}</div>
        </div>
        <dy-switch
          v-if=${!isWebmcp}
          neutral="positive"
          .checked=${isToolEnabled(toolsetId, tool.name)}
          @click=${(e) => e.stopPropagation()}
          @change=${(e) => this.#toggleTool(toolsetId, tool.name, e)}
        ></dy-switch>
      </div>
    `;
  };

  @template()
  #content = () => {
    if (!this.#s.ready) return html`<dy-loading></dy-loading>`;

    const manifest = chrome.runtime.getManifest();
    const icon = chrome.runtime.getURL(manifest.icons['128']);
    const matched = this.#matched();
    const webmcpItems = this.#s.webmcpTools.map((tool) => ({
      toolsetId: WEBMCP_TOOLSET_ID,
      toolsetName: 'WebMCP',
      tool,
      isWebmcp: true,
    }));
    const enabledCount = matched.filter((m) => isToolEnabled(m.toolsetId, m.tool.name)).length + webmcpItems.length;
    const hasAnyTools = matched.length > 0 || webmcpItems.length > 0;
    const url = this.#s.tab?.url || '';
    const tabId = this.#s.tab?.id;
    const isActive = this.#s.hostStatus === 'active';

    return html`
      <div class="flex flex-col h-screen box-border">
        <header class="flex items-center justify-between gap-2 py-3 px-3.5 border-b border-border">
          <span class="flex items-center gap-2 font-semibold text-highlight min-w-0">
            <img src=${icon} class="w-6 h-6 shrink-0" />
            <span class="truncate">${manifest.name}</span>
          </span>
          <span class=${classMap({
            'shrink-0 flex items-center gap-1.5 text-xs': true,
            'text-positive': isActive,
            'text-describe': !isActive,
          })}>
            <span class=${classMap({
              'w-2 h-2 rounded-full': true,
              'bg-positive': isActive,
              'bg-neutral': !isActive,
            })}></span>
            <span>${this.#statusLabel()}</span>
          </span>
        </header>

        <div
          v-if=${this.#s.hostStatus === 'standby'}
          class="flex items-center justify-between gap-2 py-2 px-3.5 bg-bg-light border-b border-border"
        >
          <div class="min-w-0">
            <div class="text-xs text-text">${t('hostStandbyDesc')}</div>
            <div v-if=${!!this.#s.takeoverError} class="text-xs text-negative truncate mt-0.5">
              ${this.#s.takeoverError}
            </div>
          </div>
          <dy-button
            small
            class="shrink-0"
            .disabled=${this.#s.takingOver}
            @click=${this.#takeover}
          >
            ${this.#s.takingOver ? t('takingOver') : t('takeOver')}
          </dy-button>
        </div>

        <div class="pt-3 pb-2 px-3.5 border-b border-border">
          <div class="flex items-center gap-2 min-w-0">
            <div class="shrink-0 text-xs text-describe">${t('currentTab')}</div>
            <div class="flex-1 min-w-0 text-xs text-highlight flex items-center gap-1.5 truncate" title=${url}>
              <span>🔗</span>
              <span class="truncate">${url || t('noUrl')}</span>
            </div>
            <button
              v-if=${tabId != null}
              type="button"
              class="shrink-0 font-mono text-xs text-describe hover:text-highlight bg-bg-light hover:bg-bg-hover border border-border rounded-sm px-1.5 py-0.5 cursor-pointer"
              title=${`${t('copy')} Tab ID: ${tabId}`}
              @click=${this.#copyTabId}
            >
              #${tabId}
            </button>
          </div>
          <div class="text-xs text-neutral mt-1 truncate">${t('availableToolsDesc')}</div>
        </div>

        <div class="flex-1 overflow-y-auto py-1.5 px-2">
          ${
            !hasAnyTools
              ? html`<div class="py-10 px-5 text-center text-describe text-sm">${t('noMatchingTools')}</div>`
              : html`
                  ${
                    webmcpItems.length > 0
                      ? html`
                          <div class="px-1.5 pt-1 pb-0.5 text-xs font-medium text-describe">${t('webmcpTools')}</div>
                          ${webmcpItems.map(this.#renderToolItem)}
                        `
                      : ''
                  }
                  ${
                    matched.length > 0
                      ? html`
                          <div v-if=${webmcpItems.length > 0} class="px-1.5 pt-2 pb-0.5 text-xs font-medium text-describe">
                            ${t('subscribedTools')}
                          </div>
                          ${matched.map(this.#renderToolItem)}
                        `
                      : ''
                  }
                `
          }
        </div>

        <footer class="flex items-center justify-between py-2.5 px-3.5 border-t border-border text-xs">
          <span class="text-describe">${t('enabledToolCount', enabledCount)}</span>
          <dy-action-text class="text-primary" @click=${this.#openOptions}>${t('manageToolsets')}</dy-action-text>
        </footer>
      </div>
    `;
  };
}
