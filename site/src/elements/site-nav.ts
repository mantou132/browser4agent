import { languages, localizePath } from '$gemkit/i18n';
import { REPO_URL } from '../lib/extension-store';

const LANGUAGE_NAMES: Record<string, string> = { en: 'EN', zh: '中文' };

const style = css`
  :scope {
    display: block;
    position: sticky;
    top: 0;
    z-index: 20;
    backdrop-filter: blur(14px);
    background: rgb(255 255 255 / 0.85);
    border-bottom: 1px solid var(--line);
  }
  .wrap {
    width: min(1120px, 100% - 40px);
    margin-inline: auto;
    display: flex;
    align-items: center;
    gap: 24px;
    height: 60px;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    font-size: 15px;
    letter-spacing: -0.02em;
    text-decoration: none;
    color: var(--text);
  }
  .brand img {
    width: 28px;
    height: 28px;
    border-radius: 7px;
  }
  .links {
    display: flex;
    align-items: center;
    gap: 22px;
    margin-left: auto;
    font-size: 14px;
  }
  .links a {
    color: var(--muted);
    text-decoration: none;
    white-space: nowrap;
  }
  .links a:hover,
  .links a[aria-current='page'] {
    color: var(--text);
  }
  .links a[aria-current='page'] {
    font-weight: 600;
  }
  .lang {
    display: inline-flex;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: 8px;
    overflow: hidden;
    font-size: 12px;
  }
  .lang a {
    padding: 3px 8px;
    color: var(--muted);
    text-decoration: none;
  }
  .lang a[aria-current='true'] {
    background: var(--bg-2);
    color: var(--text);
    font-weight: 600;
  }
  .cta {
    padding: 6px 12px;
    border-radius: 8px;
    background: var(--text);
    color: #ffffff !important;
    font-weight: 600;
    font-size: 13px;
  }
  .cta:hover {
    opacity: 0.9;
  }
  @media (max-width: 820px) {
    .links a:not(.keep) {
      display: none;
    }
  }
`;

@customElement('app-site-nav')
@connectStore(routeStore)
@adoptedStyle(style)
export class AppSiteNavElement extends GemElement {
  @boolattribute error: boolean;

  @template()
  #render = () => {
    const lang = i18n.currentLanguage;
    const path = routeStore.path;
    const isHome = !this.error && path === '/';
    const isMarket = !this.error && path.startsWith('/market');

    return html`
      <nav class="wrap">
        <a class="brand" href=${localizePath(lang, '/')}>
          <img src="/icon.png" alt="Browser4Agent" />
          <span>Browser4Agent</span>
        </a>
        <div class="links">
          ${
            isHome
              ? html`
                  <a href="#features">${i18n.get('navFeatures')}</a>
                  <a href="#benchmarks">${i18n.get('navBenchmarks')}</a>
                  <a href="#start">${i18n.get('navStart')}</a>
                `
              : ''
          }
          <a class="keep" href=${localizePath(lang, '/market')} aria-current=${isMarket ? 'page' : 'false'}>
            ${i18n.get('navMarket')}
          </a>
          <a href=${REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
          <div class="lang" aria-label="Language">
            ${languages.map(
              (l) => html`
                <a href=${localizePath(l, path)} aria-current=${l === lang ? 'true' : 'false'}>
                  ${LANGUAGE_NAMES[l] || l}
                </a>
              `,
            )}
          </div>
          <a class="cta keep" href=${localizePath(lang, '/install')}>${i18n.get('navInstall')}</a>
        </div>
      </nav>
    `;
  };
}
