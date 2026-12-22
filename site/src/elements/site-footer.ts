import { localizePath } from '$gemkit/i18n';
import { REPO_URL, TOOLSETS_REPO_URL } from '../lib/extension-store';

@customElement('app-site-footer')
export class AppSiteFooterElement extends GemElement {
  @template()
  #content = () => {
    const lang = i18n.currentLanguage;
    return html`
      <footer class="border-t border-zinc-200 bg-white">
        <div class="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-7 text-[13px] text-zinc-500">
          <span>Browser4Agent · ${i18n.get('footerNote')}</span>
          <div class="flex flex-wrap gap-5">
            <a class="transition hover:text-zinc-900" href=${localizePath(lang, '/market')}>${i18n.get('navMarket')}</a>
            <a class="transition hover:text-zinc-900" href=${localizePath(lang, '/install')}>${i18n.get('navInstall')}</a>
            <a class="transition hover:text-zinc-900" href=${REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
            <a class="transition hover:text-zinc-900" href=${TOOLSETS_REPO_URL} target="_blank" rel="noopener noreferrer">
              ${i18n.get('marketSubmit')}
            </a>
          </div>
        </div>
      </footer>
    `;
  };
}
