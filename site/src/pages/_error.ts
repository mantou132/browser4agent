import { type ErrorData, page } from '@mantou/gemkit';
import { localizePath } from '$gemkit/i18n';

@page<Record<string, never>, ErrorData>({
  title: ({ data }) => String(data?.status ?? 404),
})
export default class ErrorPage extends GemElement {
  @property data?: ErrorData;

  @template()
  #content = () => {
    const lang = i18n.currentLanguage;
    return html`
      <div class="flex min-h-screen flex-col">
        <app-site-nav error></app-site-nav>
        <main class="mx-auto w-full max-w-xl flex-1 px-5 py-24 text-center">
          <div class="text-6xl font-extrabold tracking-tighter text-teal-700">${this.data?.status ?? 404}</div>
          <h1 class="my-2 text-2xl font-bold text-zinc-900">${this.data?.message || i18n.get('errorHeading')}</h1>
          <p class="mb-6 text-zinc-500">${i18n.get('errorDesc')}</p>
          <div class="inline-flex gap-2.5">
            <a
              class="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800"
              href=${localizePath(lang, '/')}
            >
              ${i18n.get('backHome')}
            </a>
            <a
              class="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 transition hover:border-zinc-900"
              href=${localizePath(lang, '/market')}
            >
              ${i18n.get('navMarket')}
            </a>
          </div>
        </main>
        <app-site-footer></app-site-footer>
      </div>
    `;
  };
}
