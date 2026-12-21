import { adoptedStyle, css, GemElement, html, property, template } from '@mantou/gem';
import { page } from '@mantou/gemkit';
import { BENCHMARKS, FEATURES, REPO_URL, STORE_LINKS } from '../lib/constants';
import { fetchToolsetList, type ToolsetSummary } from '../lib/market';

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    gap: 4.5rem;
  }

  .hero {
    text-align: center;
    max-width: 52rem;
    margin: 1rem auto 0;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.3rem 0.85rem;
    border-radius: 999px;
    background: var(--b4a-accent-soft);
    color: var(--b4a-accent);
    font-size: 0.82rem;
    font-weight: 600;
    border: 1px solid rgba(79, 70, 229, 0.16);
  }

  h1 {
    margin: 1.25rem 0 1rem;
    font-size: clamp(2.15rem, 5vw, 3.35rem);
    font-weight: 800;
    line-height: 1.12;
    letter-spacing: -0.035em;
    color: var(--b4a-text);
  }

  .subtitle {
    margin: 0 auto 2rem;
    max-width: 42rem;
    font-size: 1.12rem;
    color: var(--b4a-text-muted);
  }

  .hero-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.85rem;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    padding: 0.72rem 1.35rem;
    border-radius: 0.65rem;
    font-weight: 600;
    font-size: 0.95rem;
    transition: all 0.15s ease;
  }

  .btn-primary {
    background: var(--b4a-accent);
    color: #fff;
    box-shadow: 0 8px 20px -6px rgba(79, 70, 229, 0.45);
  }

  .btn-primary:hover {
    background: var(--b4a-accent-hover);
    transform: translateY(-1px);
  }

  .btn-secondary {
    background: var(--b4a-surface);
    color: var(--b4a-text);
    border: 1px solid var(--b4a-border);
  }

  .btn-secondary:hover {
    border-color: var(--b4a-accent);
    color: var(--b4a-accent);
  }

  .store-strip {
    margin-top: 1.5rem;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 1.25rem;
    font-size: 0.86rem;
    color: var(--b4a-text-subtle);
  }

  .store-strip a {
    color: var(--b4a-text-muted);
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .store-strip a:hover {
    color: var(--b4a-accent);
  }

  .section-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.5rem;
  }

  .section-head h2 {
    margin: 0;
    font-size: 1.65rem;
    font-weight: 750;
    letter-spacing: -0.025em;
  }

  .section-head p {
    margin: 0.35rem 0 0;
    color: var(--b4a-text-muted);
    font-size: 0.96rem;
  }

  .section-link {
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--b4a-accent);
  }

  .grid-2 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 1.15rem;
  }

  .card {
    background: var(--b4a-surface);
    border: 1px solid var(--b4a-border);
    border-radius: 0.95rem;
    padding: 1.4rem;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.03);
  }

  .card h3 {
    margin: 0 0 0.5rem;
    font-size: 1.05rem;
    font-weight: 700;
  }

  .card p {
    margin: 0;
    color: var(--b4a-text-muted);
    font-size: 0.92rem;
  }

  .bench-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
    gap: 1.15rem;
  }

  .bench-card {
    background: var(--b4a-surface);
    border: 1px solid var(--b4a-border);
    border-radius: 0.95rem;
    padding: 1.35rem;
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
  }

  .bench-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .bench-title {
    font-weight: 700;
    font-size: 0.98rem;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.6rem;
    border-radius: 999px;
    background: var(--b4a-emerald-soft);
    color: var(--b4a-emerald);
    font-weight: 700;
    font-size: 0.8rem;
  }

  .bar-group {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .bar-row {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    font-size: 0.82rem;
  }

  .bar-meta {
    display: flex;
    justify-content: space-between;
    color: var(--b4a-text-muted);
  }

  .bar-meta strong {
    color: var(--b4a-text);
  }

  .bar-track {
    height: 0.45rem;
    border-radius: 999px;
    background: #f1f5f9;
    overflow: hidden;
  }

  .bar-fill {
    height: 100%;
    border-radius: 999px;
    background: #cbd5e1;
  }

  .bar-fill.b4a {
    background: linear-gradient(90deg, #4f46e5, #06b6d4);
  }

  .bench-note {
    margin: 0;
    font-size: 0.84rem;
    color: var(--b4a-text-subtle);
  }

  .toolset-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
    gap: 1.1rem;
  }

  .toolset-card {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    background: var(--b4a-surface);
    border: 1px solid var(--b4a-border);
    border-radius: 0.95rem;
    padding: 1.25rem;
    transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
  }

  .toolset-card:hover {
    transform: translateY(-2px);
    border-color: var(--b4a-accent);
    box-shadow: 0 10px 24px -12px rgba(79, 70, 229, 0.25);
  }

  .ts-head {
    display: flex;
    align-items: center;
    gap: 0.85rem;
  }

  .ts-icon {
    display: grid;
    place-items: center;
    width: 3rem;
    height: 3rem;
    border-radius: 0.8rem;
    background: var(--b4a-accent-soft);
    font-size: 1.45rem;
    flex-shrink: 0;
  }

  .ts-name {
    font-weight: 700;
    font-size: 0.98rem;
    color: var(--b4a-text);
  }

  .ts-meta {
    font-size: 0.78rem;
    color: var(--b4a-text-subtle);
    margin-top: 0.15rem;
  }

  .ts-desc {
    margin: 0;
    font-size: 0.88rem;
    color: var(--b4a-text-muted);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .cta-box {
    background: var(--b4a-code-bg);
    color: #fff;
    border-radius: 1.15rem;
    padding: 2.25rem 2rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1.5rem;
  }

  .cta-box h2 {
    margin: 0 0 0.45rem;
    font-size: 1.5rem;
  }

  .cta-box p {
    margin: 0;
    color: #94a3b8;
    font-size: 0.95rem;
  }

  .cta-cmd {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 0.65rem;
    padding: 0.75rem 1rem;
    font-family: var(--b4a-font-mono);
    font-size: 0.88rem;
    color: #e2e8f0;
  }
`;

@page<Record<string, never>, ToolsetSummary[]>({
  title: 'Home',
  load: async () => {
    const list = await fetchToolsetList();
    return list.slice(0, 6);
  },
})
@adoptedStyle(style)
export default class HomePage extends GemElement {
  @property data?: ToolsetSummary[];

  @template()
  #content = () => {
    const featured = this.data ?? [];
    return html`
      <section class="hero">
        <span class="pill">Local-First MCP · Chrome · Edge · Firefox</span>
        <h1>Let any AI agent use your real browser</h1>
        <p class="subtitle">
          Connect Claude Code, Cursor, Codex, VS Code, Zed, or Antigravity directly to your logged-in tabs over local
          MCP or CLI Skill — powered by community Page Tools, Tampermonkey for the AI era.
        </p>
        <div class="hero-actions">
          <gem-link class="btn btn-primary" path="/install">Install Browser4Agent</gem-link>
          <gem-link class="btn btn-secondary" path="/market">Browse Page Tools</gem-link>
          <a class="btn btn-secondary" href=${REPO_URL} target="_blank" rel="noopener noreferrer">View on GitHub</a>
        </div>
        <div class="store-strip">
          <span>Extensions:</span>
          ${STORE_LINKS.map(
            (store) => html`
              <a href=${store.url} target="_blank" rel="noopener noreferrer">${store.browser}</a>
            `,
          )}
        </div>
      </section>

      <section>
        <div class="section-head">
          <div>
            <h2>Why Browser4Agent</h2>
            <p>Built for real logged-in workflows without headless re-login or DOM token bloat.</p>
          </div>
        </div>
        <div class="grid-2">
          ${FEATURES.map(
            (feat) => html`
              <div class="card">
                <h3>${feat.title}</h3>
                <p>${feat.description}</p>
              </div>
            `,
          )}
        </div>
      </section>

      <section>
        <div class="section-head">
          <div>
            <h2>Verified Token Benchmarks</h2>
            <p>Same page coverage measured in o200k_base tokens on Chrome 159.</p>
          </div>
          <a
            class="section-link"
            href=${`${REPO_URL}/blob/main/docs/benchmarks.md`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Full benchmarks →
          </a>
        </div>
        <div class="bench-grid">
          ${BENCHMARKS.map((b) => {
            const max = b.playwright;
            const b4aPct = Math.max(8, Math.round((b.b4a / max) * 100));
            const dtPct = Math.round((b.devtools / max) * 100);
            return html`
              <div class="bench-card">
                <div class="bench-top">
                  <span class="bench-title">${b.task}</span>
                  <span class="badge">${b.reduction} tokens</span>
                </div>
                <div class="bar-group">
                  <div class="bar-row">
                    <div class="bar-meta">
                      <strong>Browser4Agent</strong>
                      <strong>${b.b4a.toLocaleString()}</strong>
                    </div>
                    <div class="bar-track">
                      <div class="bar-fill b4a" style=${`width: ${b4aPct}%`}></div>
                    </div>
                  </div>
                  <div class="bar-row">
                    <div class="bar-meta">
                      <span>Chrome DevTools MCP</span>
                      <span>${b.devtools.toLocaleString()}</span>
                    </div>
                    <div class="bar-track">
                      <div class="bar-fill" style=${`width: ${dtPct}%`}></div>
                    </div>
                  </div>
                  <div class="bar-row">
                    <div class="bar-meta">
                      <span>Playwright MCP</span>
                      <span>${b.playwright.toLocaleString()}</span>
                    </div>
                    <div class="bar-track">
                      <div class="bar-fill" style="width: 100%"></div>
                    </div>
                  </div>
                </div>
                <p class="bench-note">${b.note}</p>
              </div>
            `;
          })}
        </div>
      </section>

      ${
        featured.length > 0
          ? html`
              <section>
                <div class="section-head">
                  <div>
                    <h2>Community Page Tools</h2>
                    <p>Site-specific structured tools ready to subscribe inside the extension.</p>
                  </div>
                  <gem-link class="section-link" path="/market">Explore all toolsets →</gem-link>
                </div>
                <div class="toolset-grid">
                  ${featured.map(
                    (ts) => html`
                      <gem-link class="toolset-card" path=${`/market/${encodeURIComponent(ts.name)}`}>
                        <div class="ts-head">
                          <span class="ts-icon">${ts.icon || '📦'}</span>
                          <div>
                            <div class="ts-name">${ts.name}</div>
                            <div class="ts-meta">${ts.toolsCount} tools · ${ts.installCount} installs</div>
                          </div>
                        </div>
                        <p class="ts-desc">${ts.description}</p>
                      </gem-link>
                    `,
                  )}
                </div>
              </section>
            `
          : ''
      }

      <section class="cta-box">
        <div>
          <h2>Up and running in one minute</h2>
          <p>Install the browser extension, then register the local Native Host once.</p>
        </div>
        <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.85rem;">
          <code class="cta-cmd">brew install mantou132/tap/browser4agent && browser4agent</code>
          <gem-link class="btn btn-primary" path="/install">All platforms →</gem-link>
        </div>
      </section>
    `;
  };
}
