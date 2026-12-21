import { adoptedStyle, createState, css, GemElement, html, template } from '@mantou/gem';
import { page } from '@mantou/gemkit';
import { INSTALL_PLATFORMS, RELEASES_URL, STORE_LINKS } from '../lib/constants';

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    gap: 2.75rem;
    max-width: 58rem;
    margin: 0 auto;
  }

  .header h1 {
    margin: 0 0 0.65rem;
    font-size: clamp(1.85rem, 4vw, 2.5rem);
    font-weight: 800;
    letter-spacing: -0.03em;
  }

  .header p {
    margin: 0;
    color: var(--b4a-text-muted);
    font-size: 1.02rem;
  }

  .step-block {
    background: var(--b4a-surface);
    border: 1px solid var(--b4a-border);
    border-radius: 1rem;
    padding: 1.65rem;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .step-head {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .step-num {
    display: inline-grid;
    place-items: center;
    width: 1.9rem;
    height: 1.9rem;
    border-radius: 999px;
    background: var(--b4a-accent);
    color: #fff;
    font-weight: 700;
    font-size: 0.9rem;
    flex-shrink: 0;
  }

  .step-head h2 {
    margin: 0;
    font-size: 1.2rem;
    font-weight: 700;
  }

  .store-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0.9rem;
  }

  .store-card {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 1.1rem;
    border-radius: 0.8rem;
    border: 1px solid var(--b4a-border);
    background: #f8fafc;
    transition: border-color 0.15s ease, transform 0.15s ease;
  }

  .store-card:hover {
    border-color: var(--b4a-accent);
    transform: translateY(-1px);
  }

  .store-title {
    font-weight: 700;
    font-size: 0.98rem;
    color: var(--b4a-text);
  }

  .store-note {
    font-size: 0.82rem;
    color: var(--b4a-text-subtle);
  }

  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .tab {
    padding: 0.48rem 1rem;
    border-radius: 0.55rem;
    border: 1px solid var(--b4a-border);
    background: #fff;
    color: var(--b4a-text-muted);
    font-weight: 600;
    font-size: 0.88rem;
    cursor: pointer;
  }

  .tab.active {
    background: var(--b4a-accent);
    border-color: var(--b4a-accent);
    color: #fff;
  }

  .code-wrap {
    position: relative;
    background: var(--b4a-code-bg);
    color: var(--b4a-code-text);
    border-radius: 0.75rem;
    padding: 1rem 1.15rem;
    overflow-x: auto;
  }

  .code-wrap pre {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.65;
  }

  .copy-btn {
    position: absolute;
    top: 0.65rem;
    right: 0.65rem;
    padding: 0.3rem 0.7rem;
    border-radius: 0.45rem;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.08);
    color: #e2e8f0;
    font-size: 0.78rem;
    font-weight: 600;
    cursor: pointer;
  }

  .copy-btn:hover {
    background: rgba(255, 255, 255, 0.16);
  }

  .alt-label {
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--b4a-text-muted);
    margin: 0.25rem 0 -0.5rem;
  }

  .dl-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    font-size: 0.86rem;
    color: var(--b4a-text-muted);
  }

  .dl-row a {
    color: var(--b4a-accent);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .hint {
    margin: 0;
    font-size: 0.85rem;
    color: var(--b4a-text-subtle);
  }
`;

@page({
  title: 'Install',
  meta: {
    description:
      'Install Browser4Agent for Chrome, Edge, or Firefox and register the local Native Messaging Host via Homebrew, WinGet, Scoop, or Cargo.',
  },
})
@adoptedStyle(style)
export default class InstallPage extends GemElement {
  #state = createState({
    platformId: 'macos' as (typeof INSTALL_PLATFORMS)[number]['id'],
    copied: '',
  });

  #copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      this.#state({ copied: key });
      setTimeout(() => {
        if (this.#state.copied === key) this.#state({ copied: '' });
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  @template()
  #content = () => {
    const active = INSTALL_PLATFORMS.find((p) => p.id === this.#state.platformId) ?? INSTALL_PLATFORMS[0];
    return html`
      <div class="header">
        <h1>Install Browser4Agent</h1>
        <p>Two quick steps: install the browser extension, then register the local Native Host once.</p>
      </div>

      <section class="step-block">
        <div class="step-head">
          <span class="step-num">1</span>
          <h2>Install the browser extension</h2>
        </div>
        <div class="store-grid">
          ${STORE_LINKS.map(
            (store) => html`
              <a class="store-card" href=${store.url} target="_blank" rel="noopener noreferrer">
                <span class="store-title">${store.name} →</span>
                <span class="store-note">${store.note}</span>
              </a>
            `,
          )}
        </div>
        <p class="hint">
          Prefer manual sideloading? Grab <code>extension-chrome.zip</code> or <code>extension-firefox.zip</code> from
          <a href=${RELEASES_URL} target="_blank" rel="noopener noreferrer" style="color: var(--b4a-accent)">
            GitHub Releases
          </a>
          .
        </p>
      </section>

      <section class="step-block">
        <div class="step-head">
          <span class="step-num">2</span>
          <h2>Install & register the local Native Host</h2>
        </div>
        <div class="tabs">
          ${INSTALL_PLATFORMS.map(
            (p) => html`
              <button
                type="button"
                class=${`tab ${p.id === active.id ? 'active' : ''}`}
                @click=${() => this.#state({ platformId: p.id })}
              >
                ${p.name} (${p.manager})
              </button>
            `,
          )}
        </div>
        <div class="code-wrap">
          <button type="button" class="copy-btn" @click=${() => this.#copy(active.command, 'primary')}>
            ${this.#state.copied === 'primary' ? 'Copied' : 'Copy'}
          </button>
          <pre><code>${active.command}</code></pre>
        </div>
        ${
          'altCommand' in active
            ? html`
                <div class="alt-label">Alternative package manager</div>
                <div class="code-wrap">
                  <button type="button" class="copy-btn" @click=${() => this.#copy(active.altCommand, 'alt')}>
                    ${this.#state.copied === 'alt' ? 'Copied' : 'Copy'}
                  </button>
                  <pre><code>${active.altCommand}</code></pre>
                </div>
              `
            : ''
        }
        <div class="dl-row">
          <span>Direct binaries:</span>
          ${active.downloads.map(
            (d) => html`<a href=${d.url} target="_blank" rel="noopener noreferrer">${d.label}</a>`,
          )}
        </div>
        <p class="hint">${active.note}</p>
      </section>

      <section class="step-block">
        <div class="step-head">
          <span class="step-num">3</span>
          <h2>Connect your AI agent</h2>
        </div>
        <p class="hint" style="font-size: 0.94rem; color: var(--b4a-text-muted);">
          Running <code>browser4agent</code> interactively registers the Native Host for Chrome, Edge, and Firefox and
          can automatically configure MCP (<code>http://127.0.0.1:39271/mcp</code>) or the CLI Skill for Claude Code,
          Cursor, Codex, VS Code, Zed, and Antigravity. Next, browse community tools in the
          <gem-link path="/market" style="color: var(--b4a-accent); font-weight: 600;">Page Tools Market</gem-link>.
        </p>
      </section>
    `;
  };
}
