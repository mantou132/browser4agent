import { languages, localizePath } from '$gemkit/i18n';
import { REPO_URL } from '../lib/extension-store';

const LANGUAGE_NAMES: Record<string, string> = { en: 'EN', zh: '中文' };

@customElement('app-site-nav')
@connectStore(routeStore)
export class AppSiteNavElement extends GemElement {
  @boolattribute error: boolean;

  @template()
  #render = () => {
    const lang = i18n.currentLanguage;
    const path = routeStore.path;
    const isHome = !this.error && path === '/';
    const isMarket = !this.error && path.startsWith('/market');

    return html`
      <header class="sticky top-0 z-20 border-b border-zinc-200 bg-white/85 backdrop-blur-md">
        <nav class="mx-auto flex h-15 w-full max-w-6xl items-center gap-6 px-5">
          <a
            class="inline-flex items-center gap-2.5 text-[15px] font-bold tracking-tight text-zinc-900 no-underline"
            href=${localizePath(lang, '/')}
          >
            <img class="size-7 rounded-lg" src="/icon.png" alt="Browser4Agent" />
            <span>Browser4Agent</span>
          </a>

          <div class="ml-auto flex items-center gap-5 text-sm">
            ${
              isHome
                ? html`
                    <a class="hidden text-zinc-500 transition hover:text-zinc-900 md:inline" href="#features">
                      ${i18n.get('navFeatures')}
                    </a>
                    <a class="hidden text-zinc-500 transition hover:text-zinc-900 md:inline" href="#benchmarks">
                      ${i18n.get('navBenchmarks')}
                    </a>
                    <a class="hidden text-zinc-500 transition hover:text-zinc-900 md:inline" href="#start">
                      ${i18n.get('navStart')}
                    </a>
                  `
                : ''
            }
            <a
              class=${
                isMarket
                  ? 'whitespace-nowrap font-semibold text-zinc-900'
                  : 'whitespace-nowrap text-zinc-500 transition hover:text-zinc-900'
              }
              href=${localizePath(lang, '/market')}
              aria-current=${isMarket ? 'page' : 'false'}
            >
              ${i18n.get('navMarket')}
            </a>
            <a
              class="hidden text-zinc-500 transition hover:text-zinc-900 md:inline"
              href=${REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
            <div class="inline-flex items-center overflow-hidden rounded-lg border border-zinc-200 text-xs" aria-label="Language">
              ${languages.map(
                (l) => html`
                  <a
                    class=${
                      l === lang
                        ? 'bg-zinc-100 px-2 py-1 font-semibold text-zinc-900'
                        : 'px-2 py-1 text-zinc-500 transition hover:text-zinc-900'
                    }
                    href=${localizePath(l, path)}
                    aria-current=${l === lang ? 'true' : 'false'}
                  >
                    ${LANGUAGE_NAMES[l] || l}
                  </a>
                `,
              )}
            </div>
            <a
              class="whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-[13px] font-semibold text-white transition hover:bg-zinc-800"
              href=${localizePath(lang, '/install')}
            >
              ${i18n.get('navInstall')}
            </a>
          </div>
        </nav>
      </header>
    `;
  };
}
