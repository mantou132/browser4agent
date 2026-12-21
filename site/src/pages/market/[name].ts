import { adoptedStyle, createState, css, GemElement, html, property, template } from '@mantou/gem';
import { notFound, page } from '@mantou/gemkit';
import { fetchToolsetDetail, getToolsetApiUrl, type ToolsetDetail } from '../../lib/market';

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    gap: 2rem;
    max-width: 60rem;
    margin: 0 auto;
  }

  .crumb {
    font-size: 0.88rem;
    color: var(--b4a-text-subtle);
  }

  .crumb gem-link {
    color: var(--b4a-accent);
    font-weight: 600;
  }

  .hero-card {
    background: var(--b4a-surface);
    border: 1px solid var(--b4a-border);
    border-radius: 1rem;
    padding: 1.75rem;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .hero-top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 1.15rem;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 4rem;
    height: 4rem;
    border-radius: 1rem;
    background: var(--b4a-accent-soft);
    font-size: 2rem;
    flex-shrink: 0;
  }

  .hero-top h1 {
    margin: 0 0 0.35rem;
    font-size: clamp(1.5rem, 3.5vw, 2.1rem);
    font-weight: 800;
    letter-spacing: -0.025em;
  }

  .meta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    font-size: 0.85rem;
    color: var(--b4a-text-subtle);
  }

  .desc {
    margin: 0;
    font-size: 1rem;
    color: var(--b4a-text-muted);
  }

  .sub-box {
    background: #f8fafc;
    border: 1px solid var(--b4a-border);
    border-radius: 0.8rem;
    padding: 1rem 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .sub-title {
    font-weight: 700;
    font-size: 0.9rem;
  }

  .sub-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
  }

  .url-code {
    flex: 1;
    min-width: 240px;
    padding: 0.5rem 0.75rem;
    border-radius: 0.5rem;
    background: var(--b4a-code-bg);
    color: var(--b4a-code-text);
    font-size: 0.82rem;
    overflow-x: auto;
    white-space: nowrap;
  }

  .btn {
    padding: 0.5rem 0.95rem;
    border-radius: 0.5rem;
    border: none;
    background: var(--b4a-accent);
    color: #fff;
    font-weight: 600;
    font-size: 0.85rem;
    cursor: pointer;
  }

  .btn:hover {
    background: var(--b4a-accent-hover);
  }

  .btn-outline {
    background: #fff;
    color: var(--b4a-text);
    border: 1px solid var(--b4a-border-strong);
  }

  .btn-outline:hover {
    border-color: var(--b4a-accent);
    color: var(--b4a-accent);
    background: #fff;
  }

  .tools-head {
    margin: 0;
    font-size: 1.35rem;
    font-weight: 750;
  }

  .tool-card {
    background: var(--b4a-surface);
    border: 1px solid var(--b4a-border);
    border-radius: 0.95rem;
    padding: 1.4rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .tool-name {
    font-family: var(--b4a-font-mono);
    font-size: 1.02rem;
    font-weight: 700;
    color: var(--b4a-accent);
  }

  .tool-pattern {
    font-family: var(--b4a-font-mono);
    font-size: 0.8rem;
    color: var(--b4a-text-subtle);
    background: #f1f5f9;
    padding: 0.2rem 0.55rem;
    border-radius: 0.4rem;
    width: fit-content;
  }

  .tool-desc {
    margin: 0;
    font-size: 0.92rem;
    color: var(--b4a-text-muted);
  }

  .params-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }

  .params-table th,
  .params-table td {
    text-align: left;
    padding: 0.5rem 0.65rem;
    border-bottom: 1px solid var(--b4a-border);
    vertical-align: top;
  }

  .params-table th {
    color: var(--b4a-text-subtle);
    font-weight: 600;
    background: #f8fafc;
  }

  details summary {
    cursor: pointer;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--b4a-text-muted);
  }

  details pre {
    margin: 0.75rem 0 0;
    padding: 1rem;
    border-radius: 0.65rem;
    background: var(--b4a-code-bg);
    color: var(--b4a-code-text);
    font-size: 0.8rem;
    line-height: 1.55;
    overflow-x: auto;
    max-height: 26rem;
  }
`;

@page<{ name: string }, ToolsetDetail>({
  title: ({ data }) => data?.name || 'Toolset',
  meta: ({ data }) => ({
    description: data?.description
      ? `${data.name} for Browser4Agent: ${data.description}`
      : 'Browser4Agent Page Tools details and source code.',
  }),
  load: async ({ params }) => {
    const decoded = decodeURIComponent(params.name);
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
      setTimeout(() => this.#state({ copied: false }), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  @template()
  #content = () => {
    const ts = this.data;
    if (!ts) return html``;

    const apiUrl = getToolsetApiUrl(ts.name);
    const tools = ts.tools ?? [];

    return html`
      <div class="crumb">
        <gem-link path="/market">← Back to Page Tools Market</gem-link>
      </div>

      <section class="hero-card">
        <div class="hero-top">
          <span class="icon">${ts.icon || '📦'}</span>
          <div>
            <h1>${ts.name}</h1>
            <div class="meta-row">
              ${ts.author?.name ? html`<span>Author: ${ts.author.name}</span>` : ''}
              <span>${tools.length} tools</span>
              <span>${ts.installCount} installs</span>
            </div>
          </div>
        </div>

        <p class="desc">${ts.description}</p>

        <div class="sub-box">
          <div class="sub-title">Subscribe in Browser4Agent Extension</div>
          <div class="sub-row">
            <code class="url-code">${apiUrl}</code>
            <button type="button" class="btn" @click=${() => this.#copyUrl(apiUrl)}>
              ${this.#state.copied ? 'Copied URL' : 'Copy Toolset URL'}
            </button>
            <gem-link class="btn btn-outline" path="/install">Install Extension</gem-link>
          </div>
          <div style="font-size: 0.82rem; color: var(--b4a-text-subtle);">
            Open the Browser4Agent extension → Market to subscribe directly, or paste the URL in Extension Options.
          </div>
        </div>
      </section>

      <h2 class="tools-head">Included Tools (${tools.length})</h2>

      ${tools.map((tool) => {
        const props = tool.inputSchema?.properties ? Object.entries(tool.inputSchema.properties) : [];
        const requiredSet = new Set(tool.inputSchema?.required ?? []);
        return html`
          <article class="tool-card">
            <div class="tool-name">${tool.name}</div>
            ${tool.pattern ? html`<div class="tool-pattern">Matches: ${tool.pattern}</div>` : ''}
            ${tool.description ? html`<p class="tool-desc">${tool.description}</p>` : ''}
            ${
              props.length > 0
                ? html`
                    <table class="params-table">
                      <thead>
                        <tr>
                          <th>Parameter</th>
                          <th>Type</th>
                          <th>Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${props.map(
                          ([key, schema]) => html`
                            <tr>
                              <td>
                                <code>${key}</code>${requiredSet.has(key) ? ' *' : ''}
                              </td>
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
                      <summary>Inspect source code</summary>
                      <pre><code>${tool.execute}</code></pre>
                    </details>
                  `
                : ''
            }
          </article>
        `;
      })}
    `;
  };
}
