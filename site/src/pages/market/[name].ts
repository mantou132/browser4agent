import { notFound, page } from '@mantou/gemkit';
import { localizePath } from '$gemkit/i18n';
import { SITE_ORIGIN } from '../../lib/extension-store';
import { fetchToolsetDetail, getToolsetApiUrl, type ToolsetDetail } from '../../lib/market';

@page<{ name: string }, ToolsetDetail>({
  title: ({ data }) => data?.name || 'Toolset',
  meta: ({ data }) => {
    const desc = data?.description
      ? `${data.name} for Browser4Agent: ${data.description}`
      : 'Browser4Agent Page Tools details and source code.';
    return {
      description: desc,
      'og:title': `${data?.name || 'Toolset'} | Browser4Agent`,
      'og:description': desc,
      'og:type': 'article',
      'og:image': `${SITE_ORIGIN}/icon.png`,
    };
  },
  load: async ({ params }) => {
    let decoded: string;
    try {
      decoded = decodeURIComponent(params.name);
    } catch {
      notFound();
    }
    const detail = await fetchToolsetDetail(decoded);
    if (!detail) notFound();
    return detail;
  },
})
export default class ToolsetDetailPage extends GemElement {
  @property data?: ToolsetDetail;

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
        <main class="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-5 pt-9 pb-18">
          <a class="text-[13.5px] font-semibold text-teal-700 hover:underline" href=${localizePath(lang, '/market')}>
            ← ${i18n.get('backToMarket')}
          </a>

          <section class="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-6.5">
            <div class="flex flex-wrap items-center gap-4">
              <span class="grid size-14 shrink-0 place-items-center rounded-2xl border border-zinc-200 bg-zinc-50 text-3xl">
                ${ts.icon || '📦'}
              </span>
              <div>
                <h1 class="mb-1 text-2xl font-bold tracking-tight text-zinc-900 md:text-3xl">${ts.name}</h1>
                <div class="flex flex-wrap gap-3 text-[13px] text-zinc-400">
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
              <article class="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5">
                <div class="font-mono text-[15px] font-bold text-teal-800">${tool.name}</div>
                ${
                  tool.pattern
                    ? html`<span class="w-fit rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-xs text-zinc-500">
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
                          <pre class="mt-2.5 max-h-96 overflow-x-auto rounded-xl bg-[#11131a] p-3.5 font-mono text-xs leading-relaxed text-slate-200"><code>${tool.execute}</code></pre>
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
