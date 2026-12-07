import { icons } from 'duoyun-ui/lib/icons';
import { theme } from 'duoyun-ui/lib/theme';

const HOST_ID = 'b4a-tool-runner-host';

const style = css`
  :host {
    position: fixed;
    z-index: 2147483647;
    top: 16px;
    right: 16px;
    width: 360px;
    max-width: calc(100vw - 32px);
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 13px;
    line-height: 1.45;
    color: ${theme.textColor};
  }
  .panel {
    display: flex;
    flex-direction: column;
    max-height: calc(100vh - 32px);
    background: ${theme.backgroundColor};
    border: 1px solid ${theme.borderColor};
    border-radius: 10px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
    overflow: hidden;
  }
  .header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    border-bottom: 1px solid ${theme.borderColor};
    background: ${theme.lightBackgroundColor};
    cursor: move;
    user-select: none;
  }
  .title-wrap {
    flex: 1;
    min-width: 0;
  }
  .title-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .name {
    font-weight: 600;
    color: ${theme.highlightColor};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .source {
    font-size: 11px;
    color: ${theme.describeColor};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .body {
    padding: 12px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .desc {
    margin: 0;
    color: ${theme.textColor};
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .field-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  label {
    font-size: 12px;
    font-weight: 500;
    color: ${theme.highlightColor};
  }
  .type {
    font-weight: 400;
    color: ${theme.describeColor};
  }
  .req {
    color: ${theme.negativeColor};
  }
  .actions {
    display: flex;
    justify-content: flex-end;
  }
  .error {
    color: ${theme.negativeColor};
    font-size: 12px;
    word-break: break-word;
  }
  .result-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11px;
    color: ${theme.describeColor};
    margin-bottom: 4px;
  }
  pre {
    margin: 0;
    padding: 8px;
    max-height: 220px;
    overflow: auto;
    border: 1px solid ${theme.borderColor};
    border-radius: 6px;
    background: ${theme.lightBackgroundColor};
    color: ${theme.highlightColor};
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    white-space: pre-wrap;
    word-break: break-all;
  }
`;

function buildArgs(schema, drafts, missingMsg) {
  const properties = schema?.properties || {};
  const required = new Set(schema?.required || []);
  const args = {};
  for (const [key, prop] of Object.entries(properties)) {
    const raw = drafts[key];
    if (prop.type === 'boolean') {
      if (raw !== undefined) args[key] = Boolean(raw);
      continue;
    }
    const text = raw == null ? '' : String(raw).trim();
    if (!text) {
      if (required.has(key)) throw new Error(missingMsg.replace('$NAME$', key));
      continue;
    }
    if (prop.type === 'number' || prop.type === 'integer') {
      const num = Number(text);
      if (Number.isNaN(num)) throw new Error(`${key}: invalid number`);
      args[key] = prop.type === 'integer' ? Math.trunc(num) : num;
    } else if (prop.type === 'object' || prop.type === 'array') {
      args[key] = JSON.parse(text);
    } else {
      args[key] = raw;
    }
  }
  return args;
}

function runViaBridge(detail) {
  const id = `b4a-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return new Promise((resolve) => {
    const onResult = (e) => {
      if (e.detail?.id !== id) return;
      window.removeEventListener('b4a-runner-result', onResult);
      resolve(e.detail.res);
    };
    window.addEventListener('b4a-runner-result', onResult);
    window.dispatchEvent(new CustomEvent('b4a-runner-run', { detail: { id, ...detail } }));
  });
}

@customElement('b4a-tool-runner')
@adoptedStyle(style)
@shadow()
class B4aToolRunnerElement extends GemElement {
  @property payload;

  #s = createState({
    drafts: {},
    running: false,
    result: null,
    error: '',
    copied: false,
  });
  #dragOffset = null;

  @effect((i) => [i.payload])
  #resetOnPayload = () => {
    const drafts = {};
    const props = this.payload?.tool?.inputSchema?.properties || {};
    for (const [k, prop] of Object.entries(props)) {
      if (prop.default !== undefined) {
        drafts[k] = typeof prop.default === 'object' ? JSON.stringify(prop.default, null, 2) : prop.default;
      }
    }
    this.#s({ drafts, running: false, result: null, error: '', copied: false });
  };

  #close = () => {
    this.remove();
  };

  #onPointerDown = (e) => {
    if (e.composedPath().some((el) => el?.tagName === 'DY-BUTTON')) return;
    const rect = this.getBoundingClientRect();
    this.#dragOffset = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  #onPointerMove = (e) => {
    if (!this.#dragOffset) return;
    this.style.left = `${Math.max(0, Math.min(e.clientX - this.#dragOffset.x, window.innerWidth - 80))}px`;
    this.style.top = `${Math.max(0, Math.min(e.clientY - this.#dragOffset.y, window.innerHeight - 40))}px`;
    this.style.right = 'auto';
  };

  #onPointerUp = () => {
    this.#dragOffset = null;
  };

  #setArg = (key, value) => {
    this.#s({ drafts: { ...this.#s.drafts, [key]: value } });
  };

  #stopEvent = (e) => {
    e.stopPropagation();
  };

  #onKeyDown = (e) => {
    e.stopPropagation();
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      this.#run();
    }
  };

  #run = async () => {
    if (this.#s.running || !this.payload) return;
    const { tabId, toolsetId, tool, labels } = this.payload;
    let args;
    try {
      args = buildArgs(tool.inputSchema, this.#s.drafts, labels.missingRequiredParam);
    } catch (e) {
      this.#s({ error: e?.message || String(e), result: null });
      return;
    }

    this.#s({ running: true, result: null, error: '', copied: false });
    try {
      const res = await runViaBridge({
        tabId,
        toolsetId,
        toolName: tool.name,
        args,
      });
      if (!res?.ok) throw new Error(res?.error || labels.runToolFailed);
      const formatted = typeof res.result === 'string' ? res.result : JSON.stringify(res.result ?? null, null, 2);
      this.#s({ running: false, result: formatted, error: '' });
    } catch (e) {
      this.#s({ running: false, result: null, error: e?.message || labels.runToolFailed });
    }
  };

  #copy = async () => {
    if (this.#s.result == null) return;
    await navigator.clipboard?.writeText(this.#s.result);
    this.#s({ copied: true });
    setTimeout(() => this.#s({ copied: false }), 1200);
  };

  @template()
  #content = () => {
    if (!this.payload) return html``;
    const { toolsetName, isWebmcp, tool, labels } = this.payload;
    const properties = Object.entries(tool.inputSchema?.properties || {});
    const required = new Set(tool.inputSchema?.required || []);

    return html`
      <div
        class="panel"
        @keydown=${this.#onKeyDown}
        @keyup=${this.#stopEvent}
        @keypress=${this.#stopEvent}
        @input=${this.#stopEvent}
        @beforeinput=${this.#stopEvent}
        @paste=${this.#stopEvent}
        @cut=${this.#stopEvent}
        @copy=${this.#stopEvent}
      >
        <div
          class="header"
          @pointerdown=${this.#onPointerDown}
          @pointermove=${this.#onPointerMove}
          @pointerup=${this.#onPointerUp}
        >
          <div class="title-wrap">
            <div class="title-row">
              <span class="name" title=${tool.name}>${tool.name}</span>
              <dy-tag v-if=${isWebmcp} small color="informative">WebMCP</dy-tag>
            </div>
            <div class="source">${toolsetName}</div>
          </div>
          <dy-button small square color="cancel" .icon=${icons.close} title=${labels.close} @click=${this.#close}></dy-button>
        </div>

        <div class="body">
          <p v-if=${!!tool.description} class="desc">${tool.description}</p>

          ${properties.map(([key, prop]) => {
            const type = prop.type || 'any';
            const isReq = required.has(key);
            if (type === 'boolean') {
              return html`
                <div class="field-row">
                  <label title=${prop.description || ''}>
                    ${key}<span v-if=${isReq} class="req"> *</span><span class="type"> (${type})</span>
                  </label>
                  <dy-switch
                    .checked=${Boolean(this.#s.drafts[key])}
                    @change=${(e) => this.#setArg(key, e.detail)}
                  ></dy-switch>
                </div>
              `;
            }
            const placeholder = prop.description || (type === 'object' ? '{}' : type === 'array' ? '[]' : '');
            return html`
              <div class="field">
                <label title=${prop.description || ''}>
                  ${key}<span v-if=${isReq} class="req"> *</span><span class="type"> (${type})</span>
                </label>
                <dy-input
                  type=${type === 'number' || type === 'integer' ? 'number' : type === 'object' || type === 'array' ? 'textarea' : 'text'}
                  placeholder=${placeholder}
                  .value=${this.#s.drafts[key] ?? ''}
                  @change=${(e) => this.#setArg(key, e.detail)}
                ></dy-input>
              </div>
            `;
          })}

          <div class="actions">
            <dy-button small .disabled=${this.#s.running} @click=${this.#run}>
              ${this.#s.running ? labels.running : labels.runTool}
            </dy-button>
          </div>

          <div v-if=${!!this.#s.error} class="error">${this.#s.error}</div>

          <div v-if=${this.#s.result !== null}>
            <div class="result-head">
              <span>${labels.result}</span>
              <dy-action-text @click=${this.#copy}>${this.#s.copied ? labels.copied : labels.copy}</dy-action-text>
            </div>
            <pre>${this.#s.result}</pre>
          </div>
        </div>
      </div>
    `;
  };
}

globalThis.__b4aOpenToolRunner = (payload) => {
  let el = document.getElementById(HOST_ID);
  if (!el) {
    el = document.createElement('b4a-tool-runner');
    el.id = HOST_ID;
    document.documentElement.appendChild(el);
  }
  el.payload = payload;
};
