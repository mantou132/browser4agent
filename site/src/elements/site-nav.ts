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
    const isCompare = !this.error && path === '/compare';
    const isMarket = !this.error && path.startsWith('/market');

    return html`
      <header class="sticky top-0 z-20 border-b border-zinc-200 bg-white/85 backdrop-blur-md">
        <nav class="mx-auto flex h-14 w-full max-w-6xl items-center gap-2.5 px-4 sm:h-15 sm:gap-6 sm:px-5">
          <gem-link
            class="inline-flex shrink-0 items-center gap-2 text-sm font-bold tracking-tight text-zinc-900 sm:gap-2.5 sm:text-[15px]"
            path="/"
          >
            <img class="size-6 rounded-lg sm:size-7" src="/icon.png" alt="Browser4Agent" />
            <span>Browser4Agent</span>
          </gem-link>

          <div class="ml-auto flex min-w-0 items-center gap-2.5 text-[13px] sm:gap-5 sm:text-sm">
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
                isCompare
                  ? 'whitespace-nowrap font-semibold text-zinc-900'
                  : 'whitespace-nowrap text-zinc-500 transition hover:text-zinc-900'
              }
              href=${localizePath(lang, '/compare')}
              aria-current=${isCompare ? 'page' : 'false'}
            >
              ${i18n.get('navCompare')}
            </a>
            <gem-link
              class=${
                isMarket
                  ? 'whitespace-nowrap font-semibold text-zinc-900'
                  : 'whitespace-nowrap text-zinc-500 transition hover:text-zinc-900'
              }
              path="/market"
              aria-current=${isMarket ? 'page' : 'false'}
            >
              ${i18n.get('navMarket')}
            </gem-link>
            <a
              class="hidden text-zinc-500 transition hover:text-zinc-900 md:inline"
              href=${REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
            <div class="inline-flex shrink-0 items-center overflow-hidden rounded-lg border border-zinc-200 text-xs" aria-label="Language">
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
              class="hidden whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-[13px] font-semibold text-white transition hover:bg-zinc-800 sm:inline-flex"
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
