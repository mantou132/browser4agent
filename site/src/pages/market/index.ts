import { page } from '@mantou/gemkit';
import { SITE_ORIGIN, TOOLSETS_REPO_URL } from '../../lib/extension-store';
import type { ServerData } from './index.$types';

@page<Record<string, never>, ServerData>({
  title: () => i18n.get('marketPageTitle'),
  meta: () => ({
    description: i18n.get('marketSub'),
    'og:title': `${i18n.get('marketPageTitle')} | Browser4Agent`,
    'og:description': i18n.get('marketSub'),
    'og:type': 'website',
    'og:image': `${SITE_ORIGIN}/icon.png`,
  }),
})
export default class MarketPage extends GemElement {
  @property data?: ServerData;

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
            ts.author?.name?.toLowerCase().includes(q) ||
            (ts.hosts ?? []).some((host) => host.toLowerCase().includes(q)),
        )
      : all;

    return html`
      <div class="flex min-h-screen flex-col">
        <app-site-nav></app-site-nav>
        <main class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 pt-8 pb-14 sm:gap-6 sm:px-5 sm:pt-11 sm:pb-18">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 class="mb-1.5 text-3xl font-extrabold tracking-tight text-zinc-900 md:text-4xl">
                ${i18n.get('marketTitle')}
              </h1>
              <p class="m-0 max-w-2xl text-[15px] text-zinc-500">${i18n.get('marketSub')}</p>
            </div>
            <a
              class="whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-[13.5px] font-semibold text-zinc-900 transition hover:border-zinc-900"
              href=${`${TOOLSETS_REPO_URL}#contribute`}
              target="_blank"
              rel="noopener noreferrer"
            >
              ${i18n.get('marketSubmit')} →
            </a>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <input
              class="w-full max-w-md rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition focus:border-teal-700 focus:ring-3 focus:ring-teal-700/15"
              type="search"
              placeholder=${i18n.get('marketSearch')}
              .value=${this.#state.query}
              @input=${(e: Event) => this.#state({ query: (e.target as HTMLInputElement).value })}
            />
            <span class="text-[13px] text-zinc-400">${i18n.get('marketCount', String(filtered.length))}</span>
          </div>

          ${
            filtered.length > 0
              ? html`
                  <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    ${filtered.map((ts) => html`<app-toolset-card .toolset=${ts}></app-toolset-card>`)}
                  </div>
                `
              : html`
                  <div class="rounded-2xl border border-dashed border-zinc-300 px-4 py-12 text-center text-sm text-zinc-400">
                    ${i18n.get('marketEmpty')}
                  </div>
                `
          }
        </main>
        <app-site-footer></app-site-footer>
      </div>
    `;
  };
}
