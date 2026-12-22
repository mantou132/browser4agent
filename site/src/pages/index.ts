import { page } from '@mantou/gemkit';
import { localizePath } from '$gemkit/i18n';
import { DOWNLOAD_URL, REPO_URL, SITE_ORIGIN, STORE_LINKS } from '../lib/extension-store';
import { fetchToolsetList, type ToolsetSummary } from '../lib/market';

export const prerender = false;

const AGENTS = ['Claude Code', 'Cursor', 'Codex', 'VS Code', 'Zed', 'Antigravity'];

const BENCHMARKS = [
  {
    titleKey: 'benchHnThreadTitle',
    noteKey: 'benchHnThreadNote',
    b4a: 83918,
    devtools: 201548,
    playwright: 389996,
    reduction: '-78%',
  },
  {
    titleKey: 'benchGhPrTitle',
    noteKey: 'benchGhPrNote',
    b4a: 33255,
    devtools: 100304,
    playwright: 123042,
    reduction: '-73%',
  },
  {
    titleKey: 'benchHnFrontTitle',
    noteKey: 'benchHnFrontNote',
    b4a: 3424,
    devtools: 10049,
    playwright: 13638,
    reduction: '-75%',
  },
] as const;

const style = css`
  :scope {
    display: block;
  }
  .wrap {
    width: min(1120px, 100% - 40px);
    margin-inline: auto;
  }
  .hero {
    padding: 72px 0 60px;
    border-bottom: 1px solid var(--line);
    background: radial-gradient(60% 80% at 80% 0%, rgb(15 118 110 / 0.06), transparent 70%);
  }
  .hero .wrap {
    display: grid;
    grid-template-columns: 1.1fr 0.9fr;
    gap: 44px;
    align-items: center;
  }
  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 12px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--bg-2);
    color: var(--muted);
    font-size: 12.5px;
    font-weight: 500;
  }
  .eyebrow-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: var(--accent);
  }
  h1 {
    margin: 18px 0 16px;
    font-size: clamp(32px, 4.4vw, 50px);
    line-height: 1.08;
    letter-spacing: -0.035em;
    font-weight: 800;
  }
  .hero-sub {
    margin: 0 0 24px;
    font-size: 17px;
    color: var(--muted);
    max-width: 540px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    padding: 10px 18px;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 600;
    transition: opacity 0.15s ease, border-color 0.15s ease;
  }
  .btn-primary {
    background: var(--text);
    color: #ffffff;
  }
  .btn-primary:hover {
    opacity: 0.9;
  }
  .btn-secondary {
    background: var(--bg);
    color: var(--text);
    border: 1px solid var(--line-strong);
  }
  .btn-secondary:hover {
    border-color: var(--text);
  }
  .agents {
    margin-top: 22px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font-size: 12.5px;
    color: var(--subtle);
  }
  .agent-tag {
    padding: 2px 9px;
    border-radius: 6px;
    background: var(--bg-2);
    border: 1px solid var(--line);
    color: var(--muted);
    font-weight: 500;
  }
  .terminal {
    border-radius: 16px;
    background: var(--code-bg);
    border: 1px solid var(--code-line);
    color: var(--code-text);
    box-shadow: 0 24px 60px -24px rgb(15 23 42 / 0.45);
    overflow: hidden;
  }
  .term-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px;
    border-bottom: 1px solid var(--code-line);
    font: 12px var(--mono);
    color: var(--code-muted);
  }
  .dots {
    display: flex;
    gap: 6px;
  }
  .dots span {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    background: #334155;
  }
  .term-body {
    padding: 16px 18px;
    font: 12.5px / 1.65 var(--mono);
    overflow-x: auto;
  }
  .term-cmd {
    color: #ffffff;
    margin-bottom: 12px;
  }
  .term-prompt,
  .term-key {
    color: var(--code-cyan);
  }
  .term-prompt {
    margin-right: 6px;
  }
  .term-json {
    margin: 0;
  }
  .term-num {
    color: var(--code-emerald);
  }
  .term-dim {
    color: var(--code-muted);
  }
  .term-foot {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 18px;
    border-top: 1px solid var(--code-line);
    background: rgb(255 255 255 / 0.03);
    font: 12px var(--mono);
    color: var(--code-emerald);
  }
  section.block {
    padding: 64px 0;
  }
  section.alt {
    background: var(--bg-2);
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
  }
  .sec-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 26px;
  }
  .sec-head h2 {
    margin: 0;
    font-size: clamp(22px, 3vw, 30px);
    letter-spacing: -0.025em;
    font-weight: 750;
  }
  .sec-head p {
    margin: 6px 0 0;
    color: var(--muted);
    font-size: 15px;
  }
  .sec-link {
    font-size: 14px;
    font-weight: 600;
    color: var(--accent);
    white-space: nowrap;
  }
  .sec-link:hover {
    text-decoration: underline;
  }
  .grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }
  .grid-3 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
  }
  .card {
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 14px;
    padding: 22px;
  }
  .card h3 {
    margin: 0 0 8px;
    font-size: 16px;
    font-weight: 700;
  }
  .card p {
    margin: 0;
    font-size: 14px;
    color: var(--muted);
  }
  .bench-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 16px;
  }
  .bench-title {
    font-weight: 700;
    font-size: 15px;
    line-height: 1.35;
  }
  .badge {
    padding: 3px 9px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent-strong);
    font-size: 12px;
    font-weight: 700;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .bars {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .bar-meta {
    display: flex;
    justify-content: space-between;
    font-size: 12.5px;
    color: var(--muted);
    margin-bottom: 4px;
  }
  .bar-meta strong {
    color: var(--text);
  }
  .bar-track {
    height: 7px;
    border-radius: 999px;
    background: var(--bg-3);
    overflow: hidden;
  }
  .bar-fill {
    height: 100%;
    border-radius: 999px;
    background: #cbd5e1;
  }
  .bar-fill.b4a {
    background: var(--accent);
  }
  .bench-note {
    margin: 14px 0 0;
    font-size: 12.5px;
    color: var(--subtle);
  }
  .steps {
    display: flex;
    flex-direction: column;
    gap: 14px;
    max-width: 780px;
  }
  .step {
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }
  .step-num {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 999px;
    background: var(--text);
    color: #ffffff;
    font-size: 13px;
    font-weight: 700;
  }
  .store-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }
  .store-pill {
    padding: 6px 12px;
    border-radius: 8px;
    border: 1px solid var(--line-strong);
    background: var(--bg-2);
    font-size: 13px;
    font-weight: 600;
  }
  .store-pill:hover {
    border-color: var(--text);
  }
  details.more {
    margin-top: 12px;
    font-size: 13px;
    color: var(--muted);
  }
  details.more summary {
    cursor: pointer;
    font-weight: 500;
  }
  .dl-links {
    margin-top: 10px;
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 12.5px;
  }
  .dl-links a {
    color: var(--accent);
    font-weight: 500;
  }
  @media (max-width: 900px) {
    .hero .wrap,
    .grid-2,
    .grid-3 {
      grid-template-columns: 1fr;
    }
    .hero {
      padding: 48px 0;
    }
  }
`;

@page<Record<string, never>, ToolsetSummary[]>({
  title: () => i18n.get('homeTitle'),
  meta: () => ({
    description: i18n.get('siteDesc'),
    'og:title': `Browser4Agent — ${i18n.get('homeTitle')}`,
    'og:description': i18n.get('siteDesc'),
    'og:type': 'website',
    'og:image': `${SITE_ORIGIN}/icon.png`,
    'twitter:card': 'summary',
  }),
  load: async () => (await fetchToolsetList()).slice(0, 6),
})
@adoptedStyle(style)
export default class HomePage extends GemElement {
  @property data?: ToolsetSummary[];

  @template()
  #content = () => {
    const lang = i18n.currentLanguage;
    const featured = this.data ?? [];

    return html`
      <app-site-nav></app-site-nav>

      <section class="hero">
        <div class="wrap">
          <div>
            <span class="eyebrow">
              <span class="eyebrow-dot"></span>
              ${i18n.get('heroEyebrow')}
            </span>
            <h1>${i18n.get('heroTitle')}</h1>
            <p class="hero-sub">${i18n.get('heroSub')}</p>
            <div class="actions">
              <a class="btn btn-primary" href=${localizePath(lang, '/install')}>${i18n.get('heroInstall')}</a>
              <a class="btn btn-secondary" href=${localizePath(lang, '/market')}>${i18n.get('heroMarket')}</a>
              <a class="btn btn-secondary" href=${REPO_URL} target="_blank" rel="noopener noreferrer">
                ${i18n.get('heroGithub')}
              </a>
            </div>
            <div class="agents">
              <span>${i18n.get('heroWorksWith')}:</span>
              ${AGENTS.map((a) => html`<span class="agent-tag">${a}</span>`)}
            </div>
          </div>

          <div class="terminal" aria-label="Page Tool structured output example">
            <div class="term-bar">
              <span class="dots"><span></span><span></span><span></span></span>
              <span>127.0.0.1:39271/mcp</span>
            </div>
            <div class="term-body">
              <div class="term-cmd">
                <span class="term-prompt">$</span>browser4agent --tool execute_tab_tool --name get_thread
              </div>
              <pre class="term-json">{
  <span class="term-key">"toolset"</span>: "Hacker News Tools",
  <span class="term-key">"comments"</span>: <span class="term-num">719</span>,
  <span class="term-key">"depthPreserved"</span>: <span class="term-num">true</span>,
  <span class="term-key">"tokens"</span>: <span class="term-num">83918</span>, <span class="term-dim">// vs 389,996 Playwright MCP</span>
  <span class="term-key">"cloudRelay"</span>: <span class="term-num">false</span>
}</pre>
            </div>
            <div class="term-foot">
              <span>-78% tokens · same coverage</span>
              <span>YouTube 60m → 1,162 lines in ~1s</span>
            </div>
          </div>
        </div>
      </section>

      <section id="features" class="block">
        <div class="wrap">
          <div class="sec-head">
            <div>
              <h2>${i18n.get('featuresTitle')}</h2>
              <p>${i18n.get('featuresSub')}</p>
            </div>
          </div>
          <div class="grid-2">
            <div class="card">
              <h3>${i18n.get('featPageToolsTitle')}</h3>
              <p>${i18n.get('featPageToolsDesc')}</p>
            </div>
            <div class="card">
              <h3>${i18n.get('featRealBrowserTitle')}</h3>
              <p>${i18n.get('featRealBrowserDesc')}</p>
            </div>
            <div class="card">
              <h3>${i18n.get('featAnyAgentTitle')}</h3>
              <p>${i18n.get('featAnyAgentDesc')}</p>
            </div>
            <div class="card">
              <h3>${i18n.get('featLocalTitle')}</h3>
              <p>${i18n.get('featLocalDesc')}</p>
            </div>
          </div>
        </div>
      </section>

      <section id="benchmarks" class="block alt">
        <div class="wrap">
          <div class="sec-head">
            <div>
              <h2>${i18n.get('benchTitle')}</h2>
              <p>${i18n.get('benchSub')}</p>
            </div>
            <a
              class="sec-link"
              href=${`${REPO_URL}/blob/main/docs/benchmarks.md`}
              target="_blank"
              rel="noopener noreferrer"
            >
              ${i18n.get('benchFullLink')} →
            </a>
          </div>
          <div class="grid-3">
            ${BENCHMARKS.map((b) => {
              const b4aPct = Math.max(8, Math.round((b.b4a / b.playwright) * 100));
              const dtPct = Math.round((b.devtools / b.playwright) * 100);
              return html`
                <div class="card">
                  <div class="bench-top">
                    <span class="bench-title">${i18n.get(b.titleKey)}</span>
                    <span class="badge">${b.reduction} ${i18n.get('benchSaved')}</span>
                  </div>
                  <div class="bars">
                    <div>
                      <div class="bar-meta">
                        <strong>Browser4Agent</strong>
                        <strong>${b.b4a.toLocaleString()}</strong>
                      </div>
                      <div class="bar-track"><div class="bar-fill b4a" style=${`width:${b4aPct}%`}></div></div>
                    </div>
                    <div>
                      <div class="bar-meta">
                        <span>Chrome DevTools MCP</span>
                        <span>${b.devtools.toLocaleString()}</span>
                      </div>
                      <div class="bar-track"><div class="bar-fill" style=${`width:${dtPct}%`}></div></div>
                    </div>
                    <div>
                      <div class="bar-meta">
                        <span>Playwright MCP</span>
                        <span>${b.playwright.toLocaleString()}</span>
                      </div>
                      <div class="bar-track"><div class="bar-fill" style="width:100%"></div></div>
                    </div>
                  </div>
                  <p class="bench-note">${i18n.get(b.noteKey)}</p>
                </div>
              `;
            })}
          </div>
        </div>
      </section>

      ${
        featured.length > 0
          ? html`
              <section class="block">
                <div class="wrap">
                  <div class="sec-head">
                    <div>
                      <h2>${i18n.get('featuredTitle')}</h2>
                      <p>${i18n.get('featuredSub')}</p>
                    </div>
                    <a class="sec-link" href=${localizePath(lang, '/market')}>${i18n.get('featuredAll')} →</a>
                  </div>
                  <div class="grid-3">
                    ${featured.map((ts) => html`<app-toolset-card .toolset=${ts}></app-toolset-card>`)}
                  </div>
                </div>
              </section>
            `
          : ''
      }

      <section id="start" class="block alt">
        <div class="wrap">
          <div class="sec-head">
            <div>
              <h2>${i18n.get('startTitle')}</h2>
              <p>${i18n.get('startSub')}</p>
            </div>
          </div>
          <div class="steps">
            <div class="card step">
              <span class="step-num">1</span>
              <div>
                <h3>${i18n.get('step1Title')}</h3>
                <p>${i18n.get('step1Desc')}</p>
                <div class="store-pills">
                  ${STORE_LINKS.map(
                    (s) => html`
                      <a class="store-pill" href=${s.url} target="_blank" rel="noopener noreferrer">${s.browser} →</a>
                    `,
                  )}
                </div>
              </div>
            </div>
            <div class="card step">
              <span class="step-num">2</span>
              <div>
                <h3>${i18n.get('step2Title')}</h3>
                <p>${i18n.get('step2Desc')}</p>
                <app-cmd command="brew install mantou132/tap/browser4agent"></app-cmd>
                <details class="more">
                  <summary>${i18n.get('step2More')}</summary>
                  <app-cmd command="winget install --id Mantou.Browser4Agent --exact"></app-cmd>
                  <app-cmd command="cargo install browser4agent"></app-cmd>
                  <div class="dl-links">
                    <a href=${`${DOWNLOAD_URL}/browser4agent-aarch64-apple-darwin.tar.gz`}>macOS arm64</a>
                    <a href=${`${DOWNLOAD_URL}/browser4agent-x86_64-pc-windows-msvc.zip`}>Windows x64</a>
                    <a href=${`${DOWNLOAD_URL}/browser4agent-x86_64-unknown-linux-gnu.tar.gz`}>Linux x64</a>
                  </div>
                </details>
              </div>
            </div>
            <div class="card step">
              <span class="step-num">3</span>
              <div>
                <h3>${i18n.get('step3Title')}</h3>
                <p>${i18n.get('step3Desc')}</p>
                <app-cmd command="browser4agent"></app-cmd>
              </div>
            </div>
          </div>
        </div>
      </section>

      <app-site-footer></app-site-footer>
    `;
  };
}
