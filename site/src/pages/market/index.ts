import { adoptedStyle, createState, css, GemElement, html, property, template } from '@mantou/gem';
import { page } from '@mantou/gemkit';
import { TOOLSETS_REPO_URL } from '../../lib/constants';
import { fetchToolsetList, type ToolsetSummary } from '../../lib/market';

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    gap: 2rem;
  }

  .header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
  }

  .header h1 {
    margin: 0 0 0.4rem;
    font-size: clamp(1.75rem, 3.8vw, 2.35rem);
    font-weight: 800;
    letter-spacing: -0.03em;
  }

  .header p {
    margin: 0;
    color: var(--b4a-text-muted);
    max-width: 44rem;
  }

  .submit-btn {
    display: inline-flex;
    align-items: center;
    padding: 0.58rem 1.05rem;
    border-radius: 0.6rem;
    border: 1px solid var(--b4a-border);
    background: var(--b4a-surface);
    font-weight: 600;
    font-size: 0.88rem;
    color: var(--b4a-text);
  }

  .submit-btn:hover {
    border-color: var(--b4a-accent);
    color: var(--b4a-accent);
  }

  .search-bar {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .search-input {
    width: 100%;
    max-width: 30rem;
    padding: 0.7rem 1rem;
    border-radius: 0.65rem;
    border: 1px solid var(--b4a-border-strong);
    background: var(--b4a-surface);
    font-size: 0.95rem;
    color: var(--b4a-text);
    outline: none;
  }

  .search-input:focus {
    border-color: var(--b4a-accent);
    box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.14);
  }

  .count {
    font-size: 0.86rem;
    color: var(--b4a-text-subtle);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 1.15rem;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    background: var(--b4a-surface);
    border: 1px solid var(--b4a-border);
    border-radius: 0.95rem;
    padding: 1.3rem;
    transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
  }

  .card:hover {
    transform: translateY(-2px);
    border-color: var(--b4a-accent);
    box-shadow: 0 10px 24px -12px rgba(79, 70, 229, 0.25);
  }

  .card-head {
    display: flex;
    align-items: flex-start;
    gap: 0.85rem;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 3.1rem;
    height: 3.1rem;
    border-radius: 0.85rem;
    background: var(--b4a-accent-soft);
    font-size: 1.5rem;
    flex-shrink: 0;
  }

  .name {
    font-weight: 700;
    font-size: 1rem;
    color: var(--b4a-text);
  }

  .author {
    font-size: 0.8rem;
    color: var(--b4a-text-subtle);
    margin-top: 0.15rem;
  }

  .desc {
    margin: 0;
    font-size: 0.88rem;
    color: var(--b4a-text-muted);
    flex: 1;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .card-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 0.75rem;
    border-top: 1px solid var(--b4a-border);
    font-size: 0.8rem;
    color: var(--b4a-text-subtle);
  }

  .pill {
    padding: 0.18rem 0.55rem;
    border-radius: 999px;
    background: #f1f5f9;
    color: var(--b4a-text-muted);
    font-weight: 600;
  }

  .empty {
    padding: 3rem 1rem;
    text-align: center;
    color: var(--b4a-text-subtle);
    background: var(--b4a-surface);
    border: 1px dashed var(--b4a-border-strong);
    border-radius: 0.95rem;
  }
`;

@page<Record<string, never>, ToolsetSummary[]>({
  title: 'Page Tools Market',
  meta: {
    description:
      'Browse open-source Page Tools for Browser4Agent: structured AI browser tools for YouTube, Hacker News, GitHub, LinkedIn, Google Docs, and more.',
  },
  load: async () => fetchToolsetList(),
})
@adoptedStyle(style)
export default class MarketPage extends GemElement {
  @property data?: ToolsetSummary[];

  #state = createState({ query: '' });

  @template()
  #content = () => {
    const all = this.data ?? [];
    const q = this.#state.query.trim().toLowerCase();
    const filtered = q
      ? all.filter(
          (ts) =>
            ts.name.toLowerCase().includes(q) ||
            ts.description.toLowerCase().includes(q) ||
            ts.author?.name?.toLowerCase().includes(q),
        )
      : all;

    return html`
      <div class="header">
        <div>
          <h1>Page Tools Market</h1>
          <p>
            Site-specific structured tools shared like userscripts. Inspect schemas and source code before subscribing
            inside the Browser4Agent extension.
          </p>
        </div>
        <a class="submit-btn" href=${TOOLSETS_REPO_URL} target="_blank" rel="noopener noreferrer">
          Submit a Toolset on GitHub →
        </a>
      </div>

      <div class="search-bar">
        <input
          class="search-input"
          type="search"
          placeholder="Search toolsets (e.g. YouTube, Hacker News, GitHub, LinkedIn)..."
          .value=${this.#state.query}
          @input=${(e: Event) => this.#state({ query: (e.target as HTMLInputElement).value })}
        />
        <span class="count">${filtered.length} toolsets</span>
      </div>

      ${
        filtered.length > 0
          ? html`
              <div class="grid">
                ${filtered.map(
                  (ts) => html`
                    <gem-link class="card" path=${`/market/${encodeURIComponent(ts.name)}`}>
                      <div class="card-head">
                        <span class="icon">${ts.icon || '📦'}</span>
                        <div>
                          <div class="name">${ts.name}</div>
                          ${ts.author?.name ? html`<div class="author">by ${ts.author.name}</div>` : ''}
                        </div>
                      </div>
                      <p class="desc">${ts.description || 'No description provided.'}</p>
                      <div class="card-foot">
                        <span class="pill">${ts.toolsCount} tools</span>
                        <span>${ts.installCount} installs · View details →</span>
                      </div>
                    </gem-link>
                  `,
                )}
              </div>
            `
          : html`<div class="empty">No matching toolsets found.</div>`
      }
    `;
  };
}
