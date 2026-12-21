import { type ErrorData, page } from '@mantou/gemkit';
import { localizePath } from '$gemkit/i18n';

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }
  main {
    flex: 1;
    width: min(640px, 100% - 40px);
    margin: 96px auto;
    text-align: center;
  }
  .code {
    font-size: 56px;
    font-weight: 800;
    letter-spacing: -0.04em;
    color: var(--accent);
  }
  h1 {
    margin: 8px 0;
    font-size: 24px;
  }
  p {
    margin: 0 0 24px;
    color: var(--muted);
  }
  .actions {
    display: inline-flex;
    gap: 10px;
  }
  a {
    padding: 9px 16px;
    border-radius: 9px;
    font-size: 14px;
    font-weight: 600;
    background: var(--text);
    color: #fff;
  }
  a.sec {
    background: var(--bg);
    color: var(--text);
    border: 1px solid var(--line-strong);
  }
`;

@page('404')
@adoptedStyle(style)
export default class ErrorPage extends GemElement {
  @property data?: ErrorData;

  @template()
  #content = () => {
    const lang = i18n.currentLanguage;
    return html`
      <app-site-nav error></app-site-nav>
      <main>
        <div class="code">${this.data?.status ?? 404}</div>
        <h1>${this.data?.message || i18n.get('errorHeading')}</h1>
        <p>${i18n.get('errorDesc')}</p>
        <div class="actions">
          <a href=${localizePath(lang, '/')}>${i18n.get('backHome')}</a>
          <a class="sec" href=${localizePath(lang, '/market')}>${i18n.get('navMarket')}</a>
        </div>
      </main>
      <app-site-footer></app-site-footer>
    `;
  };
}
