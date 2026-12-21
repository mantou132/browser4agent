import { page } from '@mantou/gemkit';
import { RELEASES_URL, STORE_LINKS } from '../lib/extension-store';

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }
  main {
    flex: 1;
    width: min(760px, 100% - 40px);
    margin: 56px auto;
  }
  h1 {
    margin: 0 0 10px;
    font-size: clamp(24px, 3.5vw, 34px);
    letter-spacing: -0.025em;
  }
  p.sub {
    margin: 0 0 28px;
    color: var(--muted);
  }
  .stores {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 14px;
    margin-bottom: 24px;
  }
  .store {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 18px;
    border-radius: 12px;
    border: 1px solid var(--line);
    background: var(--bg);
    transition: border-color 0.15s ease;
  }
  .store:hover {
    border-color: var(--text);
  }
  .store strong {
    font-size: 15px;
  }
  .store span {
    font-size: 13px;
    color: var(--muted);
  }
  .cli {
    padding: 20px;
    border-radius: 12px;
    border: 1px solid var(--line);
    background: var(--bg-2);
    margin-bottom: 18px;
  }
  .cli h2 {
    margin: 0 0 6px;
    font-size: 15px;
  }
  .sideload {
    font-size: 13.5px;
    color: var(--muted);
  }
  .sideload a {
    color: var(--accent);
    text-decoration: underline;
  }
`;

@page({
  title: () => i18n.get('installPageTitle'),
  meta: () => ({ description: i18n.get('installPageSub') }),
})
@adoptedStyle(style)
export default class InstallFallbackPage extends GemElement {
  @template()
  #content = () => html`
    <app-site-nav></app-site-nav>
    <main>
      <h1>${i18n.get('installPageTitle')}</h1>
      <p class="sub">${i18n.get('installPageSub')}</p>
      <div class="stores">
        ${STORE_LINKS.map(
          (store) => html`
            <a class="store" href=${store.url} target="_blank" rel="noopener noreferrer">
              <strong>${store.name} →</strong>
              <span>${store.note}</span>
            </a>
          `,
        )}
      </div>
      <div class="cli">
        <h2>${i18n.get('step2Title')}</h2>
        <app-cmd command="brew install mantou132/tap/browser4agent && browser4agent"></app-cmd>
        <app-cmd command="winget install --id Mantou.Browser4Agent --exact && browser4agent"></app-cmd>
      </div>
      <p class="sideload">
        ${i18n.get('installSideload')}
        <a href=${RELEASES_URL} target="_blank" rel="noopener noreferrer">GitHub Releases →</a>
      </p>
    </main>
    <app-site-footer></app-site-footer>
  `;
}
