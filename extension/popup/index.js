import { openExtensionPage } from '@/shared/tabs.js';
import { setPageI18n, t } from '../shared/i18n.js';
import { initStore, isToolEnabled, setToolEnabled, toolStore } from '../shared/tool-store.js';

setPageI18n();

@customElement('agent-popup-page')
@connectStore(toolStore)
class AgentPopupPageElement extends GemElement {
  #s = createState({
    tab: null,
    ready: false,
    hostStatus: 'disconnected',
    takingOver: false,
    takeoverError: '',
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
    ]).then(([, [tab], host]) => {
      this.#s({
        tab,
        hostStatus: host?.status || 'disconnected',
        ready: true,
      });
    });

    return () => chrome.runtime.onMessage.removeListener(onMessage);
  };

  #openOptions = async () => {
    await openExtensionPage('options/index.html');
    window.close();
  };

  #openWelcome = async () => {
    await openExtensionPage('pages/welcome.html');
    window.close();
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
    setToolEnabled(toolsetId, toolName, e.detail);
  };

  #matched() {
    const url = this.#s.tab?.url || '';
    const out = [];
    for (const ts of toolStore.toolsets) {
      if (!ts.enabled) continue;
      for (const tool of ts.tools || []) {
        if (new URLPattern(tool.pattern).test(url)) {
          out.push({ toolsetId: ts.id, toolsetName: ts.name, tool });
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

  @template()
  #content = () => {
    if (!this.#s.ready) return html`<dy-loading></dy-loading>`;

    const manifest = chrome.runtime.getManifest();
    const icon = chrome.runtime.getURL(manifest.icons['128']);
    const matched = this.#matched();
    const enabledCount = matched.filter((m) => isToolEnabled(m.toolsetId, m.tool.name)).length;
    const url = this.#s.tab?.url || '';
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

        <div
          v-if=${this.#s.hostStatus === 'disconnected'}
          class="flex items-center justify-between gap-2 py-2 px-3.5 bg-bg-light border-b border-border"
        >
          <span class="text-xs text-describe truncate">${t('hostDisconnectedDesc')}</span>
          <dy-action-text class="text-xs text-primary shrink-0" @click=${this.#openWelcome}>
            ${t('setupGuide')}
          </dy-action-text>
        </div>

        <div class="pt-3 pb-2 px-3.5 border-b border-border">
          <div class="flex items-center gap-2 min-w-0">
            <div class="shrink-0 text-xs text-describe">${t('currentTab')}</div>
            <div class="flex-1 min-w-0 text-xs text-highlight flex items-center gap-1.5 truncate" title=${url}>
              <span>🔗</span>
              <span class="truncate">${url || t('noUrl')}</span>
            </div>
          </div>
          <div class="text-xs text-neutral mt-1">${t('availableToolsDesc')}</div>
        </div>

        <div class="flex-1 overflow-y-auto py-1.5 px-2">
          ${
            matched.length === 0
              ? html`<div class="py-10 px-5 text-center text-describe text-sm">${t('noMatchingTools')}</div>`
              : matched.map(
                  ({ toolsetId, toolsetName, tool }) => html`
                    <div class="flex items-center gap-2.5 py-2 px-1.5 rounded-sm hover:bg-bg-hover">
                      <dy-avatar square>${this.#initial(tool.name)}</dy-avatar>
                      <div class="flex-1 min-w-0">
                        <div class="text-sm font-medium text-highlight truncate" title=${`${tool.name} · ${toolsetName}`}>${tool.name}</div>
                        <div class="text-xs text-describe truncate mt-0.5">${toolsetName} · ${tool.description || '—'}</div>
                      </div>
                      <dy-switch
                        neutral="positive"
                        .checked=${isToolEnabled(toolsetId, tool.name)}
                        @change=${(e) => this.#toggleTool(toolsetId, tool.name, e)}
                      ></dy-switch>
                    </div>
                  `,
                )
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
