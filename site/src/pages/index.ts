import { page } from '@mantou/gemkit';
import { localizePath } from '$gemkit/i18n';
import { DOWNLOAD_URL, REPO_URL, SITE_ORIGIN, STORE_LINKS, TOOLSETS_REPO_URL } from '../lib/extension-store';
import type { ServerData } from './index.$types';

const AGENTS = ['Claude Code', 'Cursor', 'Codex', 'VS Code', 'Zed', 'Antigravity'];

const FEATURES = [
  ['featPageToolsTitle', 'featPageToolsDesc'],
  ['featRealBrowserTitle', 'featRealBrowserDesc'],
  ['featAnyAgentTitle', 'featAnyAgentDesc'],
  ['featLocalTitle', 'featLocalDesc'],
] as const;

const BENCHMARKS = [
  {
    titleKey: 'benchHnThreadTitle',
    noteKey: 'benchHnThreadNote',
    b4a: 83918,
    devtools: 201548,
    playwright: 389996,
    reduction: '-78%',
  },
  {
    titleKey: 'benchGhPrTitle',
    noteKey: 'benchGhPrNote',
    b4a: 33255,
    devtools: 100304,
    playwright: 123042,
    reduction: '-73%',
  },
  {
    titleKey: 'benchHnFrontTitle',
    noteKey: 'benchHnFrontNote',
    b4a: 3424,
    devtools: 10049,
    playwright: 13638,
    reduction: '-75%',
  },
] as const;

@page<Record<string, never>, ServerData>({
  title: () => i18n.get('homeTitle'),
  meta: () => ({
    description: i18n.get('siteDesc'),
    'og:title': `Browser4Agent — ${i18n.get('homeTitle')}`,
    'og:description': i18n.get('siteDesc'),
    'og:type': 'website',
    'og:image': `${SITE_ORIGIN}/icon.png`,
    'twitter:card': 'summary',
  }),
})
export default class HomePage extends GemElement {
  @property data?: ServerData;

  @template()
  #content = () => {
    const lang = i18n.currentLanguage;
    const featured = this.data ?? [];

    return html`
      <app-site-nav></app-site-nav>

      <section class="border-b border-zinc-200 bg-[radial-gradient(60%_80%_at_80%_0%,rgb(15_118_110/0.06),transparent_70%)] py-9 sm:py-12 md:py-18">
        <div class="mx-auto grid w-full max-w-6xl items-center gap-8 px-4 sm:px-5 lg:grid-cols-[1.1fr_0.9fr] lg:gap-11">
          <div class="min-w-0">
            <span class="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-600">
              <span class="size-1.5 rounded-full bg-teal-700"></span>
              ${i18n.get('heroEyebrow')}
            </span>
            <h1 class="mt-4 mb-3.5 text-3xl font-extrabold leading-[1.1] tracking-tight text-zinc-900 sm:mt-4.5 sm:mb-4 sm:text-4xl md:text-5xl">
              ${i18n.get('heroTitle')}
            </h1>
            <p class="mb-5 max-w-xl text-[15px] leading-relaxed text-zinc-500 sm:mb-6 sm:text-[17px]">${i18n.get('heroSub')}</p>
            <div class="flex flex-wrap gap-2.5">
              <a
                class="inline-flex items-center rounded-xl bg-zinc-900 px-4.5 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-800"
                href=${localizePath(lang, '/install')}
              >
                ${i18n.get('heroInstall')}
              </a>
              <gem-link
                class="inline-flex items-center rounded-xl border border-zinc-300 bg-white px-4.5 py-2.5 text-sm font-semibold text-zinc-900 transition hover:border-zinc-900"
                path="/market"
              >
                ${i18n.get('heroMarket')}
              </gem-link>
              <a
                class="inline-flex items-center rounded-xl border border-zinc-300 bg-white px-4.5 py-2.5 text-sm font-semibold text-zinc-900 transition hover:border-zinc-900"
                href=${REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                ${i18n.get('heroGithub')}
              </a>
            </div>
            <div class="mt-5.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span>${i18n.get('heroWorksWith')}:</span>
              ${AGENTS.map(
                (a) =>
                  html`<span class="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-medium text-zinc-600">${a}</span>`,
              )}
            </div>
          </div>

          <div class="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-[#11131a] text-slate-200 shadow-2xl shadow-slate-900/25">
            <div class="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <span class="flex items-center gap-2 text-xs font-medium text-slate-400">
                <span class="size-2 rounded-full bg-teal-400"></span>
                ${i18n.get('heroDemoTitle')}
              </span>
              <span class="rounded-full border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-[11px] font-semibold text-slate-300">YouTube Tools</span>
            </div>
            <div class="space-y-4 p-4 sm:p-5">
              <div class="ml-auto max-w-[92%] rounded-2xl rounded-br-md bg-slate-800 px-3.5 py-3">
                <div class="mb-1 text-[11px] font-semibold text-slate-400">${i18n.get('heroDemoUser')}</div>
                <p class="m-0 text-sm leading-relaxed text-white">${i18n.get('heroDemoPrompt')}</p>
              </div>
              <div class="flex gap-2.5">
                <span class="grid size-7 shrink-0 place-items-center rounded-full bg-teal-400/15 text-xs font-bold text-teal-300">B</span>
                <div class="min-w-0 flex-1">
                  <div class="mb-2 flex flex-wrap items-center gap-2">
                    <span class="text-xs font-semibold text-slate-200">${i18n.get('heroDemoAgent')}</span>
                    <span class="rounded-full bg-teal-400/10 px-2 py-0.5 text-[10px] font-medium text-teal-300">YouTube Tools</span>
                  </div>
                  <div class="rounded-2xl rounded-tl-md border border-slate-700 bg-[#191d27] p-3.5">
                    <p class="m-0 text-[13px] leading-relaxed text-slate-300">${i18n.get('heroDemoAction')}</p>
                    <div class="mt-3 rounded-xl border border-slate-700/80 bg-[#11151e] p-3">
                      <div class="mb-1.5 flex items-center gap-2 text-xs font-semibold text-slate-200">
                        <span class="size-1.5 rounded-full bg-emerald-400"></span>
                        ${i18n.get('heroDemoOutput')}
                      </div>
                      <p class="m-0 text-xs leading-relaxed text-slate-400">${i18n.get('heroDemoOutputDesc')}</p>
                      <div class="mt-3 flex flex-wrap gap-1.5">
                        <span class="rounded-md bg-slate-800 px-2 py-1 text-[10px] text-slate-300">${i18n.get('heroDemoTag1')}</span>
                        <span class="rounded-md bg-slate-800 px-2 py-1 text-[10px] text-slate-300">${i18n.get('heroDemoTag2')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div class="flex items-center justify-between gap-3 border-t border-slate-800 bg-white/[0.03] px-4 py-2.5 text-[11px] text-slate-400">
              <span>${i18n.get('heroDemoFooter')}</span>
              <span class="shrink-0 font-medium text-emerald-400">${i18n.get('heroDemoLocal')}</span>
            </div>
          </div>
        </div>
      </section>

      <section id="features" class="py-11 sm:py-16">
        <div class="mx-auto w-full max-w-6xl px-4 sm:px-5">
          <div class="mb-7">
            <h2 class="text-2xl font-bold tracking-tight text-zinc-900 md:text-3xl">${i18n.get('featuresTitle')}</h2>
            <p class="mt-1.5 text-[15px] text-zinc-500">${i18n.get('featuresSub')}</p>
          </div>
          <div class="grid gap-4 md:grid-cols-2">
            ${FEATURES.map(
              ([titleKey, descKey]) => html`
                <div class="rounded-2xl border border-zinc-200 bg-white p-5.5">
                  <h3 class="mb-2 text-base font-bold text-zinc-900">${i18n.get(titleKey)}</h3>
                  <p class="m-0 text-sm leading-relaxed text-zinc-500">${i18n.get(descKey)}</p>
                </div>
              `,
            )}
          </div>
        </div>
      </section>

      ${
        featured.length > 0
          ? html`
              <section class="py-11 sm:py-16">
                <div class="mx-auto w-full max-w-6xl px-4 sm:px-5">
                  <div class="mb-7 flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h2 class="text-2xl font-bold tracking-tight text-zinc-900 md:text-3xl">${i18n.get('featuredTitle')}</h2>
                      <p class="mt-1.5 text-[15px] text-zinc-500">${i18n.get('featuredSub')}</p>
                    </div>
                    <gem-link
                      class="whitespace-nowrap text-sm font-semibold text-teal-700 hover:underline"
                      path="/market"
                    >
                      ${i18n.get('featuredAll')} →
                    </gem-link>
                  </div>
                  <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    ${featured.map((ts) => html`<app-toolset-card .toolset=${ts}></app-toolset-card>`)}
                  </div>
                </div>
              </section>
            `
          : ''
      }

      <section class="pb-8 sm:pb-10">
        <div class="mx-auto w-full max-w-6xl px-4 sm:px-5">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 px-4 py-4 sm:px-5">
            <div>
              <h2 class="m-0 text-sm font-bold text-zinc-900">${i18n.get('contributeTitle')}</h2>
              <p class="mt-1 mb-0 text-[13px] text-zinc-500">${i18n.get('contributeSub')}</p>
            </div>
            <a
              class="whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-[13px] font-semibold text-zinc-900 transition hover:border-zinc-900"
              href=${`${TOOLSETS_REPO_URL}#contribute`}
              target="_blank"
              rel="noopener noreferrer"
            >
              ${i18n.get('contributeLink')} →
            </a>
          </div>
        </div>
      </section>

      <section id="benchmarks" class="border-y border-zinc-200 bg-zinc-50 py-11 sm:py-16">
        <div class="mx-auto w-full max-w-6xl px-4 sm:px-5">
          <div class="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 class="text-2xl font-bold tracking-tight text-zinc-900 md:text-3xl">${i18n.get('benchTitle')}</h2>
              <p class="mt-1.5 text-[15px] text-zinc-500">${i18n.get('benchSub')}</p>
            </div>
            <gem-link
              class="whitespace-nowrap text-sm font-semibold text-teal-700 hover:underline"
              path="/compare"
            >
              ${i18n.get('benchFullLink')} →
            </gem-link>
          </div>
          <div class="grid gap-4 lg:grid-cols-3">
            ${BENCHMARKS.map((b) => {
              const b4aPct = Math.max(8, Math.round((b.b4a / b.playwright) * 100));
              const dtPct = Math.round((b.devtools / b.playwright) * 100);
              return html`
                <div class="rounded-2xl border border-zinc-200 bg-white p-5.5">
                  <div class="mb-4 flex items-start justify-between gap-2.5">
                    <span class="text-[15px] font-bold leading-snug text-zinc-900">${i18n.get(b.titleKey)}</span>
                    <span class="shrink-0 whitespace-nowrap rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                      ${b.reduction} ${i18n.get('benchSaved')}
                    </span>
                  </div>
                  <div class="flex flex-col gap-2.5">
                    <div>
                      <div class="mb-1 flex justify-between text-xs font-semibold text-zinc-900">
                        <span>Browser4Agent</span>
                        <span>${b.b4a.toLocaleString()}</span>
                      </div>
                      <div class="h-1.5 overflow-hidden rounded-full bg-zinc-100">
                        <div class="h-full rounded-full bg-teal-700" style=${`width:${b4aPct}%`}></div>
                      </div>
                    </div>
                    <div>
                      <div class="mb-1 flex justify-between text-xs text-zinc-500">
                        <span>Chrome DevTools MCP</span>
                        <span>${b.devtools.toLocaleString()}</span>
                      </div>
                      <div class="h-1.5 overflow-hidden rounded-full bg-zinc-100">
                        <div class="h-full rounded-full bg-slate-300" style=${`width:${dtPct}%`}></div>
                      </div>
                    </div>
                    <div>
                      <div class="mb-1 flex justify-between text-xs text-zinc-500">
                        <span>Playwright MCP</span>
                        <span>${b.playwright.toLocaleString()}</span>
                      </div>
                      <div class="h-1.5 overflow-hidden rounded-full bg-zinc-100">
                        <div class="h-full w-full rounded-full bg-slate-300"></div>
                      </div>
                    </div>
                  </div>
                  <p class="mt-3.5 mb-0 text-xs text-zinc-400">${i18n.get(b.noteKey)}</p>
                </div>
              `;
            })}
          </div>
        </div>
      </section>

      <section id="start" class="border-t border-zinc-200 bg-zinc-50 py-11 sm:py-16">
        <div class="mx-auto w-full max-w-6xl px-4 sm:px-5">
          <div class="mb-7">
            <h2 class="text-2xl font-bold tracking-tight text-zinc-900 md:text-3xl">${i18n.get('startTitle')}</h2>
            <p class="mt-1.5 text-[15px] text-zinc-500">${i18n.get('startSub')}</p>
          </div>
          <div class="flex max-w-3xl flex-col gap-3.5">
            <div class="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-3.5 rounded-2xl border border-zinc-200 bg-white p-4 sm:gap-4 sm:p-5.5">
              <span class="grid size-8 place-items-center rounded-full bg-zinc-900 text-xs font-bold text-white">1</span>
              <div>
                <h3 class="mb-1.5 text-base font-bold text-zinc-900">${i18n.get('step1Title')}</h3>
                <p class="m-0 text-sm text-zinc-500">${i18n.get('step1Desc')}</p>
                <div class="mt-3 flex flex-wrap gap-2">
                  ${STORE_LINKS.map(
                    (s) => html`
                      <a
                        class="rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-[13px] font-semibold text-zinc-900 transition hover:border-zinc-900"
                        href=${s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        ${s.browser} →
                      </a>
                    `,
                  )}
                </div>
              </div>
            </div>

            <div class="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-3.5 rounded-2xl border border-zinc-200 bg-white p-4 sm:gap-4 sm:p-5.5">
              <span class="grid size-8 place-items-center rounded-full bg-zinc-900 text-xs font-bold text-white">2</span>
              <div>
                <h3 class="mb-1.5 text-base font-bold text-zinc-900">${i18n.get('step2Title')}</h3>
                <p class="m-0 text-sm text-zinc-500">${i18n.get('step2Desc')}</p>
                <app-cmd command="brew install mantou132/tap/browser4agent"></app-cmd>
                <details class="mt-3 text-[13px] text-zinc-500">
                  <summary class="cursor-pointer font-medium">${i18n.get('step2More')}</summary>
                  <app-cmd command="winget install --id Mantou.Browser4Agent --exact"></app-cmd>
                  <app-cmd command="cargo install browser4agent"></app-cmd>
                  <div class="mt-2.5 flex flex-wrap gap-3 text-xs font-medium text-teal-700">
                    <a class="hover:underline" href=${`${DOWNLOAD_URL}/browser4agent-aarch64-apple-darwin.tar.gz`}>macOS arm64</a>
                    <a class="hover:underline" href=${`${DOWNLOAD_URL}/browser4agent-x86_64-pc-windows-msvc.zip`}>Windows x64</a>
                    <a class="hover:underline" href=${`${DOWNLOAD_URL}/browser4agent-x86_64-unknown-linux-gnu.tar.gz`}>Linux x64</a>
                  </div>
                </details>
              </div>
            </div>

            <div class="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-3.5 rounded-2xl border border-zinc-200 bg-white p-4 sm:gap-4 sm:p-5.5">
              <span class="grid size-8 place-items-center rounded-full bg-zinc-900 text-xs font-bold text-white">3</span>
              <div>
                <h3 class="mb-1.5 text-base font-bold text-zinc-900">${i18n.get('step3Title')}</h3>
                <p class="m-0 text-sm text-zinc-500">${i18n.get('step3Desc')}</p>
                <app-cmd command="browser4agent"></app-cmd>
              </div>
            </div>
          </div>
        </div>
      </section>

      <app-site-footer></app-site-footer>
    `;
  };
}
