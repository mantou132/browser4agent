import { REPO_URL } from '../lib/extension-store';
import { htmlTemplate } from '../lib/html';

const proseStyle = css`
  .prose h1 {
    font-size: clamp(1.75rem, 3.5vw, 2.25rem);
    font-weight: 700;
    letter-spacing: -0.025em;
    line-height: 1.2;
    margin: 0 0 1.25rem;
    color: #18181b;
  }
  .prose h2 {
    font-size: 1.375rem;
    font-weight: 600;
    letter-spacing: -0.015em;
    margin: 2.5rem 0 0.875rem;
    padding-bottom: 0.5rem;
    border-bottom: 1px solid #e4e4e7;
    color: #18181b;
  }
  .prose h3 {
    font-size: 1.0625rem;
    font-weight: 600;
    margin: 1.75rem 0 0.625rem;
    color: #18181b;
  }
  .prose p,
  .prose ul {
    margin: 0 0 1rem;
    line-height: 1.75;
    color: #3f3f46;
  }
  .prose ul {
    padding-left: 1.5rem;
    list-style: disc;
  }
  .prose li + li {
    margin-top: 0.375rem;
  }
  .prose a {
    color: #18181b;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .prose code {
    font-size: 0.875em;
    background: #f4f4f5;
    padding: 0.125rem 0.375rem;
    border-radius: 0.25rem;
  }
  .prose table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.875rem;
  }
  .prose th,
  .prose td {
    border: 1px solid #e4e4e7;
    padding: 0.5rem 0.75rem;
    text-align: left;
  }
  .prose th {
    background: #fafafa;
    font-weight: 600;
    color: #18181b;
  }
`;

@page({
  title: () => i18n.get('compareTitle'),
  meta: () => ({
    description: i18n.get('compareDesc'),
    'og:title': `${i18n.get('compareTitle')} | Browser4Agent`,
    'og:description': i18n.get('compareDesc'),
  }),
})
@adoptedStyle(proseStyle)
export default class ComparePage extends GemElement {
  @property data?: string;

  @template()
  #render = () => html`
    <app-site-nav></app-site-nav>
    <main class="mx-auto w-full max-w-4xl px-4 py-12 sm:px-5 sm:py-16">
      <article class="prose">${this.data ? htmlTemplate(this.data) : ''}</article>
      <div class="mt-12 border-t border-zinc-200 pt-6 text-sm text-zinc-500">
        <a
          class="underline underline-offset-4 hover:text-zinc-900"
          href=${`${REPO_URL}/blob/main/docs/comparison.md`}
          target="_blank"
          rel="noopener noreferrer"
        >
          ${i18n.get('editOnGithub')}
        </a>
      </div>
    </main>
    <app-site-footer></app-site-footer>
  `;
}
