import { notFound, page } from '@mantou/gemkit';
import { localizePath } from '$gemkit/i18n';
import { SITE_ORIGIN } from '../../lib/extension-store';
import { fetchToolsetDetail, getToolsetApiUrl, type ToolsetDetail } from '../../lib/market';

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }
  main {
    flex: 1;
    width: min(920px, 100% - 40px);
    margin: 36px auto 72px;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }
  .crumb {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--accent);
  }
  .crumb:hover {
    text-decoration: underline;
  }
  .hero {
    padding: 26px;
    border: 1px solid var(--line);
    border-radius: 16px;
    background: var(--bg);
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .hero-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border-radius: 14px;
    background: var(--bg-2);
    border: 1px solid var(--line);
    font-size: 28px;
    flex-shrink: 0;
  }
  h1 {
    margin: 0 0 4px;
    font-size: clamp(22px, 3.2vw, 30px);
    letter-spacing: -0.025em;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 13px;
    color: var(--subtle);
  }
  .desc {
    margin: 0;
    font-size: 15.5px;
    color: var(--muted);
  }
  .sub-box {
    padding: 16px;
    border-radius: 12px;
    border: 1px solid var(--line);
    background: var(--bg-2);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .sub-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .sub-title {
    font-size: 14px;
    font-weight: 700;
  }
  .sub-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .btn {
    padding: 7px 14px;
    border-radius: 8px;
    border: none;
    background: var(--text);
    color: #ffffff;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    text-decoration: none;
  }
  .btn:hover {
    opacity: 0.9;
  }
  .btn-outline {
    background: var(--bg);
    color: var(--text);
    border: 1px solid var(--line-strong);
  }
  .sub-hint {
    margin: 0;
    font-size: 13px;
    color: var(--muted);
  }
  h2.section-title {
    margin: 8px 0 0;
    font-size: 19px;
    font-weight: 750;
  }
  .tool-card {
    padding: 20px;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--bg);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .tool-name {
    font: 700 15px var(--mono);
    color: var(--accent-strong);
  }
  .pattern {
    display: inline-block;
    width: fit-content;
    padding: 2px 8px;
    border-radius: 6px;
    background: var(--bg-2);
    border: 1px solid var(--line);
    font: 12px var(--mono);
    color: var(--muted);
  }
  .tool-desc {
    margin: 0;
    font-size: 14px;
    color: var(--muted);
  }
  table.params {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }
  table.params th,
  table.params td {
    text-align: left;
    padding: 8px 10px;
    border-bottom: 1px solid var(--line);
    vertical-align: top;
  }
  table.params th {
    background: var(--bg-2);
    color: var(--subtle);
    font-weight: 600;
  }
  details summary {
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    color: var(--muted);
  }
  details pre {
    margin: 10px 0 0;
    padding: 14px;
    border-radius: 10px;
    background: var(--code-bg);
    color: var(--code-text);
    font-size: 12.5px;
    line-height: 1.6;
    overflow-x: auto;
    max-height: 400px;
  }
`;

@page<{ name: string }, ToolsetDetail>({
  title: ({ data }) => data?.name || 'Toolset',
  meta: ({ data }) => {
    const desc = data?.description
      ? `${data.name} for Browser4Agent: ${data.description}`
      : 'Browser4Agent Page Tools details and source code.';
    return {
      description: desc,
      'og:title': `${data?.name || 'Toolset'} | Browser4Agent`,
      'og:description': desc,
      'og:type': 'article',
      'og:image': `${SITE_ORIGIN}/icon.png`,
    };
  },
  load: async ({ params }) => {
    let decoded: string;
    try {
      decoded = decodeURIComponent(params.name);
    } catch {
      notFound();
    }
    const detail = await fetchToolsetDetail(decoded);
    if (!detail) notFound();
    return detail;
  },
})
@adoptedStyle(style)
export default class ToolsetDetailPage extends GemElement {
  @property data?: ToolsetDetail;

  #state = createState({ copied: false });

  #copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      this.#state({ copied: true });
      setTimeout(() => this.#state({ copied: false }), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  @template()
  #content = () => {
    const ts = this.data;
    if (!ts) return html``;

    const lang = i18n.currentLanguage;
    const apiUrl = getToolsetApiUrl(ts.name);
    const tools = ts.tools ?? [];

    return html`
      <app-site-nav></app-site-nav>
      <main>
        <a class="crumb" href=${localizePath(lang, '/market')}>← ${i18n.get('backToMarket')}</a>

        <section class="hero">
          <div class="hero-top">
            <span class="icon">${ts.icon || '📦'}</span>
            <div>
              <h1>${ts.name}</h1>
              <div class="meta">
                ${ts.author?.name ? html`<span>${i18n.get('authorLabel')}: ${ts.author.name}</span>` : ''}
                <span>${i18n.get('toolsCount', String(tools.length))}</span>
                <span>${i18n.get('installsCount', String(ts.installCount))}</span>
              </div>
            </div>
          </div>

          <p class="desc">${ts.description}</p>

          <div class="sub-box">
            <div class="sub-head">
              <span class="sub-title">${i18n.get('subscribeTitle')}</span>
              <div class="sub-actions">
                <button type="button" class="btn" @click=${() => this.#copyUrl(apiUrl)}>
                  ${i18n.get(this.#state.copied ? 'copied' : 'copyUrl')}
                </button>
                <a class="btn btn-outline" href=${localizePath(lang, '/install')}>${i18n.get('heroInstall')}</a>
              </div>
            </div>
            <p class="sub-hint">${i18n.get('subscribeHint')}</p>
          </div>
        </section>

        <h2 class="section-title">${i18n.get('includedTools', String(tools.length))}</h2>

        ${tools.map((tool) => {
          const props = tool.inputSchema?.properties ? Object.entries(tool.inputSchema.properties) : [];
          const requiredSet = new Set(tool.inputSchema?.required ?? []);
          return html`
            <article class="tool-card">
              <div class="tool-name">${tool.name}</div>
              ${tool.pattern ? html`<span class="pattern">${i18n.get('matchesLabel')}: ${tool.pattern}</span>` : ''}
              ${tool.description ? html`<p class="tool-desc">${tool.description}</p>` : ''}
              ${
                props.length > 0
                  ? html`
                      <table class="params">
                        <thead>
                          <tr>
                            <th>${i18n.get('paramHeader')}</th>
                            <th>${i18n.get('typeHeader')}</th>
                            <th>${i18n.get('descHeader')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${props.map(
                            ([key, schema]) => html`
                              <tr>
                                <td><code>${key}</code>${requiredSet.has(key) ? ' *' : ''}</td>
                                <td><code>${schema.type || 'any'}</code></td>
                                <td>${schema.description || '—'}</td>
                              </tr>
                            `,
                          )}
                        </tbody>
                      </table>
                    `
                  : ''
              }
              ${
                tool.execute
                  ? html`
                      <details>
                        <summary>${i18n.get('inspectCode')}</summary>
                        <pre><code>${tool.execute}</code></pre>
                      </details>
                    `
                  : ''
              }
            </article>
          `;
        })}
      </main>
      <app-site-footer></app-site-footer>
    `;
  };
}
