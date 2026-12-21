import { localizePath } from '$gemkit/i18n';
import { REPO_URL, TOOLSETS_REPO_URL } from '../lib/extension-store';

const style = css`
  :scope {
    display: block;
    border-top: 1px solid var(--line);
    background: var(--bg);
  }
  .wrap {
    width: min(1120px, 100% - 40px);
    margin-inline: auto;
    padding: 28px 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    font-size: 13px;
    color: var(--muted);
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
  }
  a {
    color: var(--muted);
    text-decoration: none;
  }
  a:hover {
    color: var(--text);
  }
`;

@customElement('app-site-footer')
@adoptedStyle(style)
export class AppSiteFooterElement extends GemElement {
  @template()
  #content = () => {
    const lang = i18n.currentLanguage;
    return html`
      <footer class="wrap">
        <span>Browser4Agent · ${i18n.get('footerNote')}</span>
        <div class="links">
          <a href=${localizePath(lang, '/market')}>${i18n.get('navMarket')}</a>
          <a href=${localizePath(lang, '/install')}>${i18n.get('navInstall')}</a>
          <a href=${REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href=${TOOLSETS_REPO_URL} target="_blank" rel="noopener noreferrer">${i18n.get('marketSubmit')}</a>
        </div>
      </footer>
    `;
  };
}
