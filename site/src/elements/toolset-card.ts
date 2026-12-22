import { localizePath } from '$gemkit/i18n';
import type { ToolsetSummary } from '../lib/market';

@customElement('app-toolset-card')
export class AppToolsetCardElement extends GemElement {
  @property toolset?: ToolsetSummary;

  @template()
  #content = () => {
    const ts = this.toolset;
    if (!ts) return html``;
    const href = localizePath(i18n.currentLanguage, `/market/${encodeURIComponent(ts.name)}`);
    return html`
      <a
        class="flex h-full flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4.5 text-zinc-900 no-underline transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
        href=${href}
      >
        <div class="flex items-center gap-3">
          <span class="grid size-10.5 shrink-0 place-items-center rounded-xl border border-zinc-200 bg-zinc-50 text-xl">
            ${ts.icon || '📦'}
          </span>
          <div class="min-w-0">
            <div class="truncate text-[15px] font-semibold leading-snug text-zinc-900">${ts.name}</div>
            ${ts.author?.name ? html`<div class="mt-0.5 truncate text-xs text-zinc-400">${ts.author.name}</div>` : ''}
          </div>
        </div>
        <p class="m-0 line-clamp-3 flex-1 text-[13.5px] leading-relaxed text-zinc-500">${ts.description}</p>
        <div class="flex items-center justify-between border-t border-zinc-100 pt-3 text-xs text-zinc-400">
          <span class="rounded-full bg-zinc-100 px-2.5 py-0.5 font-medium text-zinc-800">
            ${i18n.get('toolsCount', String(ts.toolsCount))}
          </span>
          <span>${i18n.get('installsCount', String(ts.installCount))} · ${i18n.get('viewDetails')} →</span>
        </div>
      </a>
    `;
  };
}
