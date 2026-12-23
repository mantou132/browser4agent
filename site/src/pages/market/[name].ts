import 'duoyun-ui/elements/code-block';
import { page } from '@mantou/gemkit';
import { localizePath } from '$gemkit/i18n';
import { SITE_ORIGIN } from '../../lib/extension-store';
import { getToolsetApiUrl } from '../../lib/market';
import type { Params, ServerData } from './[name].$types';

function formatMeta(key: Parameters<typeof i18n.get>[0], ...args: string[]): string {
  return args.reduce((text, value, i) => text.replace(`$${i + 1}`, value), i18n.get(key));
}

function extractSites(tools: ServerData['tools'] = []): string[] {
  const sites = new Set<string>();
  for (const tool of tools) {
    if (!tool.pattern) continue;
    const match = tool.pattern.match(/^(?:[a-z*]+:\/\/)?([^/?#*]+)/i);
    const host = match?.[1]?.replace(/^(\*\.|www\.)+/, '').toLowerCase();
    if (host?.includes('.')) sites.add(host);
  }
  return [...sites];
}

@page<Params, ServerData>({
  title: ({ data }) => {
    const name = data?.name || 'Toolset';
    const sites = extractSites(data?.tools).slice(0, 2).join(', ');
    return sites ? formatMeta('toolsetPageTitleWithSites', name, sites) : formatMeta('toolsetPageTitle', name);
  },
  meta: ({ data }) => {
    const name = data?.name || 'Toolset';
    const sites = extractSites(data?.tools).slice(0, 2).join(', ');
    const title = sites ? formatMeta('toolsetPageTitleWithSites', name, sites) : formatMeta('toolsetPageTitle', name);
    const rawDesc = (data?.description?.trim() || '').replace(/([^.。!?])$/, '$1.');
    const desc = sites
      ? formatMeta('toolsetPageDescWithSites', name, sites, rawDesc)
      : formatMeta('toolsetPageDesc', name, rawDesc);
    return {
      description: desc,
      'og:title': `${title} | Browser4Agent`,
      'og:description': desc,
      'og:type': 'article',
      'og:image': `${SITE_ORIGIN}/icon.png`,
    };
  },
})
export default class ToolsetDetailPage extends GemElement {
  @property data?: ServerData;

  #state = createState({ copied: false });

  #copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      this.#state({ copied: true });
      setTimeout(() => this.#state({ copied: false }), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  @template()
  #content = () => {
    const ts = this.data;
    if (!ts) return html``;

    const lang = i18n.currentLanguage;
    const apiUrl = getToolsetApiUrl(ts.name);
    const tools = ts.tools ?? [];

    return html`
      <div class="flex min-h-screen flex-col">
        <app-site-nav></app-site-nav>
        <main class="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-4 pt-7 pb-14 sm:gap-6 sm:px-5 sm:pt-9 sm:pb-18">
          <gem-link class="text-[13.5px] font-semibold text-teal-700 hover:underline" path="/market">
            ← ${i18n.get('backToMarket')}
          </gem-link>

          <section class="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6.5">
            <div class="flex items-start gap-3.5 sm:items-center sm:gap-4">
              <span class="grid size-12 shrink-0 place-items-center rounded-2xl border border-zinc-200 bg-zinc-50 text-2xl sm:size-14 sm:text-3xl">
                ${ts.icon || '📦'}
              </span>
              <div class="min-w-0 flex-1">
                <h1 class="mb-1 text-2xl font-bold tracking-tight text-zinc-900 md:text-3xl">${ts.name}</h1>
                <div class="flex flex-wrap gap-3 text-[13px] text-zinc-400">
                  ${extractSites(tools).map((site) => html`<span class="font-mono text-zinc-500">${site}</span>`)}
                  ${ts.author?.name ? html`<span>${i18n.get('authorLabel')}: ${ts.author.name}</span>` : ''}
                  <span>${i18n.get('toolsCount', String(tools.length))}</span>
                  <span>${i18n.get('installsCount', String(ts.installCount))}</span>
                </div>
              </div>
            </div>

            <p class="m-0 text-[15.5px] leading-relaxed text-zinc-500">${ts.description}</p>

            <div class="flex flex-col gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
              <div class="flex flex-wrap items-center justify-between gap-2.5">
                <span class="text-sm font-bold text-zinc-900">${i18n.get('subscribeTitle')}</span>
                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    class="cursor-pointer rounded-lg bg-zinc-900 px-3.5 py-1.5 text-[13px] font-semibold text-white transition hover:bg-zinc-800"
                    @click=${() => this.#copyUrl(apiUrl)}
                  >
                    ${i18n.get(this.#state.copied ? 'copied' : 'copyUrl')}
                  </button>
                  <a
                    class="rounded-lg border border-zinc-300 bg-white px-3.5 py-1.5 text-[13px] font-semibold text-zinc-900 transition hover:border-zinc-900"
                    href=${localizePath(lang, '/install')}
                  >
                    ${i18n.get('heroInstall')}
                  </a>
                </div>
              </div>
              <p class="m-0 text-[13px] text-zinc-500">${i18n.get('subscribeHint')}</p>
            </div>
          </section>

          <h2 class="mt-2 mb-0 text-lg font-bold text-zinc-900">${i18n.get('includedTools', String(tools.length))}</h2>

          ${tools.map((tool) => {
            const props = tool.inputSchema?.properties ? Object.entries(tool.inputSchema.properties) : [];
            const requiredSet = new Set(tool.inputSchema?.required ?? []);
            return html`
              <article class="flex min-w-0 flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5">
                <div class="break-words font-mono text-[15px] font-bold text-teal-800">${tool.name}</div>
                ${
                  tool.pattern
                    ? html`<span class="w-fit max-w-full break-all rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-xs text-zinc-500">
                        ${i18n.get('matchesLabel')}: ${tool.pattern}
                      </span>`
                    : ''
                }
                ${tool.description ? html`<p class="m-0 text-sm leading-relaxed text-zinc-500">${tool.description}</p>` : ''}
                ${
                  props.length > 0
                    ? html`
                        <div class="overflow-x-auto">
                          <table class="w-full border-collapse text-[13px]">
                            <thead>
                              <tr class="border-b border-zinc-200 bg-zinc-50 text-left text-zinc-500">
                                <th class="px-2.5 py-2 font-semibold">${i18n.get('paramHeader')}</th>
                                <th class="px-2.5 py-2 font-semibold">${i18n.get('typeHeader')}</th>
                                <th class="px-2.5 py-2 font-semibold">${i18n.get('descHeader')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              ${props.map(
                                ([key, schema]) => html`
                                  <tr class="border-b border-zinc-100 align-top">
                                    <td class="px-2.5 py-2 font-mono text-zinc-900">${key}${requiredSet.has(key) ? ' *' : ''}</td>
                                    <td class="px-2.5 py-2 font-mono text-zinc-600">${schema.type || 'any'}</td>
                                    <td class="px-2.5 py-2 text-zinc-600">${schema.description || '—'}</td>
                                  </tr>
                                `,
                              )}
                            </tbody>
                          </table>
                        </div>
                      `
                    : ''
                }
                ${
                  tool.execute
                    ? html`
                        <details>
                          <summary class="cursor-pointer text-[13px] font-semibold text-zinc-500 hover:text-zinc-900">
                            ${i18n.get('inspectCode')}
                          </summary>
                          <dy-code-block class="mt-2.5 block max-h-96 max-w-full overflow-auto rounded-xl border border-zinc-200 text-xs" codelang="javascript">${tool.execute}</dy-code-block>
                        </details>
                      `
                    : ''
                }
              </article>
            `;
          })}
        </main>
        <app-site-footer></app-site-footer>
      </div>
    `;
  };
}
