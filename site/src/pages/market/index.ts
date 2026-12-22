import { page } from '@mantou/gemkit';
import { SITE_ORIGIN, TOOLSETS_REPO_URL } from '../../lib/extension-store';
import { fetchToolsetList, type ToolsetSummary } from '../../lib/market';

export const prerender = false;

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }
  main {
    flex: 1;
    width: min(1120px, 100% - 40px);
    margin: 44px auto 72px;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
  }
  h1 {
    margin: 0 0 6px;
    font-size: clamp(26px, 3.8vw, 36px);
    letter-spacing: -0.03em;
    font-weight: 800;
  }
  .sub {
    margin: 0;
    max-width: 660px;
    color: var(--muted);
    font-size: 15px;
  }
  .submit-btn {
    padding: 8px 14px;
    border: 1px solid var(--line-strong);
    border-radius: 9px;
    background: var(--bg);
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text);
    white-space: nowrap;
  }
  .submit-btn:hover {
    border-color: var(--text);
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }
  input.search {
    width: 100%;
    max-width: 440px;
    padding: 10px 14px;
    border: 1px solid var(--line-strong);
    border-radius: 10px;
    background: var(--bg);
    font-size: 14px;
    color: var(--text);
    outline: none;
  }
  input.search:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px rgb(15 118 110 / 0.12);
  }
  .count {
    font-size: 13px;
    color: var(--subtle);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
    gap: 16px;
  }
  .empty {
    padding: 48px 16px;
    text-align: center;
    border: 1px dashed var(--line-strong);
    border-radius: 14px;
    color: var(--subtle);
  }
`;

@page<Record<string, never>, ToolsetSummary[]>({
  title: () => i18n.get('marketTitle'),
  meta: () => ({
    description: i18n.get('marketSub'),
    'og:title': `${i18n.get('marketTitle')} | Browser4Agent`,
    'og:description': i18n.get('marketSub'),
    'og:type': 'website',
    'og:image': `${SITE_ORIGIN}/icon.png`,
  }),
  load: fetchToolsetList,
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
      <app-site-nav></app-site-nav>
      <main>
        <div class="head">
          <div>
            <h1>${i18n.get('marketTitle')}</h1>
            <p class="sub">${i18n.get('marketSub')}</p>
          </div>
          <a class="submit-btn" href=${TOOLSETS_REPO_URL} target="_blank" rel="noopener noreferrer">
            ${i18n.get('marketSubmit')} →
          </a>
        </div>

        <div class="bar">
          <input
            class="search"
            type="search"
            placeholder=${i18n.get('marketSearch')}
            .value=${this.#state.query}
            @input=${(e: Event) => this.#state({ query: (e.target as HTMLInputElement).value })}
          />
          <span class="count">${i18n.get('marketCount', String(filtered.length))}</span>
        </div>

        ${
          filtered.length > 0
            ? html`
                <div class="grid">
                  ${filtered.map((ts) => html`<app-toolset-card .toolset=${ts}></app-toolset-card>`)}
                </div>
              `
            : html`<div class="empty">${i18n.get('marketEmpty')}</div>`
        }
      </main>
      <app-site-footer></app-site-footer>
    `;
  };
}
