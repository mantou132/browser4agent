import { localizePath } from '$gemkit/i18n';
import { REPO_URL, TOOLSETS_REPO_URL } from '../lib/extension-store';

@customElement('app-site-footer')
export class AppSiteFooterElement extends GemElement {
  @template()
  #content = () => {
    const lang = i18n.currentLanguage;
    return html`
      <footer class="border-t border-zinc-200 bg-white">
        <div class="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-7 text-[13px] text-zinc-500 sm:px-5">
          <span>Browser4Agent · ${i18n.get('footerNote')}</span>
          <div class="flex flex-wrap gap-5">
            <gem-link class="transition hover:text-zinc-900" path="/market">${i18n.get('navMarket')}</gem-link>
            <gem-link class="transition hover:text-zinc-900" path="/compare">${i18n.get('navCompare')}</gem-link>
            <a class="transition hover:text-zinc-900" href=${localizePath(lang, '/install')}>${i18n.get('navInstall')}</a>
            <a class="transition hover:text-zinc-900" href=${REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
            <a class="transition hover:text-zinc-900" href=${`${TOOLSETS_REPO_URL}#contribute`} target="_blank" rel="noopener noreferrer">
              ${i18n.get('marketSubmit')}
            </a>
          </div>
        </div>
      </footer>
    `;
  };
}
