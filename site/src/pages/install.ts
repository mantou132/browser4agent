import { page } from '@mantou/gemkit';
import { RELEASES_URL, STORE_LINKS } from '../lib/extension-store';

@page({
  title: () => i18n.get('installPageTitle'),
  meta: () => ({ description: i18n.get('installPageSub') }),
})
export default class InstallFallbackPage extends GemElement {
  @template()
  #content = () => html`
    <div class="flex min-h-screen flex-col">
      <app-site-nav></app-site-nav>
      <main class="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-5 sm:py-14">
        <h1 class="mb-2.5 text-3xl font-extrabold tracking-tight text-zinc-900">${i18n.get('installPageTitle')}</h1>
        <p class="mb-7 text-zinc-500">${i18n.get('installPageSub')}</p>
        <div class="mb-6 grid gap-3.5 sm:grid-cols-3">
          ${STORE_LINKS.map(
            (store) => html`
              <a
                class="flex flex-col gap-1 rounded-xl border border-zinc-200 bg-white p-4.5 transition hover:border-zinc-900"
                href=${store.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <strong class="text-[15px] text-zinc-900">${store.name} →</strong>
                <span class="text-[13px] text-zinc-500">${store.note}</span>
              </a>
            `,
          )}
        </div>
        <div class="mb-4.5 rounded-xl border border-zinc-200 bg-zinc-50 p-5">
          <h2 class="mb-1.5 text-[15px] font-bold text-zinc-900">${i18n.get('step2Title')}</h2>
          <app-cmd command="brew install mantou132/tap/browser4agent"></app-cmd>
          <app-cmd command="scoop bucket add mantou132 https://github.com/mantou132/scoop-bucket"></app-cmd>
          <app-cmd command="scoop install browser4agent"></app-cmd>
          <h2 class="mt-5 mb-1.5 text-[15px] font-bold text-zinc-900">${i18n.get('step3Title')}</h2>
          <p class="text-[13px] text-zinc-500">${i18n.get('step3Desc')}</p>
          <app-cmd command="browser4agent"></app-cmd>
          <app-cmd command="browser4agent --tool list_tabs"></app-cmd>
        </div>
        <p class="text-[13.5px] text-zinc-500">
          ${i18n.get('installSideload')}
          <a class="text-teal-700 underline" href=${RELEASES_URL} target="_blank" rel="noopener noreferrer">
            GitHub Releases →
          </a>
        </p>
      </main>
      <app-site-footer></app-site-footer>
    </div>
  `;
}
