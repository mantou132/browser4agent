import { localizePath } from '$gemkit/i18n';
import type { ToolsetSummary } from '../lib/market';

const style = css`
  :scope {
    display: block;
    height: 100%;
  }
  a.card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    height: 100%;
    padding: 18px;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--bg);
    text-decoration: none;
    color: var(--text);
    transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
  }
  a.card:hover {
    border-color: var(--line-strong);
    transform: translateY(-2px);
    box-shadow: 0 10px 24px -16px rgb(15 23 42 / 0.2);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    border-radius: 10px;
    background: var(--bg-2);
    border: 1px solid var(--line);
    font-size: 20px;
    flex-shrink: 0;
  }
  .name {
    font-weight: 650;
    font-size: 15px;
    line-height: 1.3;
    color: var(--text);
  }
  .author {
    font-size: 12px;
    color: var(--subtle);
    margin-top: 2px;
  }
  .desc {
    margin: 0;
    flex: 1;
    font-size: 13.5px;
    line-height: 1.55;
    color: var(--muted);
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 12px;
    border-top: 1px solid var(--line);
    font-size: 12px;
    color: var(--subtle);
  }
  .pill {
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--bg-2);
    color: var(--text);
    font-weight: 500;
  }
`;

@customElement('app-toolset-card')
@adoptedStyle(style)
export class AppToolsetCardElement extends GemElement {
  @property toolset?: ToolsetSummary;

  @template()
  #content = () => {
    const ts = this.toolset;
    if (!ts) return html``;
    const href = localizePath(i18n.currentLanguage, `/market/${encodeURIComponent(ts.name)}`);
    return html`
      <a class="card" href=${href}>
        <div class="head">
          <span class="icon">${ts.icon || '📦'}</span>
          <div>
            <div class="name">${ts.name}</div>
            ${ts.author?.name ? html`<div class="author">${ts.author.name}</div>` : ''}
          </div>
        </div>
        <p class="desc">${ts.description}</p>
        <div class="foot">
          <span class="pill">${i18n.get('toolsCount', String(ts.toolsCount))}</span>
          <span>${i18n.get('installsCount', String(ts.installCount))} · ${i18n.get('viewDetails')} →</span>
        </div>
      </a>
    `;
  };
}
