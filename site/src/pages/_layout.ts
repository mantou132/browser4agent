import { adoptedStyle, css, GemElement, html, template } from '@mantou/gem';
import { layout } from '@mantou/gemkit';
import { REPO_URL, TOOLSETS_REPO_URL } from '../lib/constants';

const style = css`
  :scope {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    background:
      radial-gradient(circle at 84% 6%, rgba(129, 140, 248, 0.16), transparent 34rem),
      radial-gradient(circle at 12% 90%, rgba(139, 92, 246, 0.1), transparent 30rem),
      linear-gradient(180deg, #ffffff 0%, #f8fafc 48%, #f5f3ff 100%);
  }

  header {
    position: sticky;
    top: 0;
    z-index: 20;
    backdrop-filter: blur(12px);
    background: rgba(255, 255, 255, 0.84);
    border-bottom: 1px solid var(--b4a-border);
  }

  .nav-inner {
    max-width: 72rem;
    margin: 0 auto;
    padding: 0.85rem 1.5rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    font-weight: 700;
    font-size: 1.05rem;
    letter-spacing: -0.02em;
    color: var(--b4a-text);
  }

  .brand-mark {
    display: inline-grid;
    place-items: center;
    width: 1.85rem;
    height: 1.85rem;
    border-radius: 0.55rem;
    background: linear-gradient(135deg, #4f46e5, #7c3aed);
    color: #fff;
    font-size: 0.85rem;
    font-weight: 800;
  }

  nav {
    display: flex;
    align-items: center;
    gap: 1.4rem;
    font-size: 0.92rem;
    font-weight: 500;
    color: var(--b4a-text-muted);
  }

  nav gem-link:hover,
  nav a:hover {
    color: var(--b4a-accent);
  }

  .nav-cta {
    display: inline-flex;
    align-items: center;
    padding: 0.45rem 0.95rem;
    border-radius: 0.55rem;
    background: var(--b4a-accent);
    color: #ffffff;
    font-weight: 600;
    font-size: 0.88rem;
    transition: background 0.15s ease;
  }

  .nav-cta:hover {
    background: var(--b4a-accent-hover);
    color: #ffffff;
  }

  main {
    flex: 1;
    width: 100%;
    max-width: 72rem;
    margin: 0 auto;
    padding: 2.5rem 1.5rem 4rem;
  }

  footer {
    border-top: 1px solid var(--b4a-border);
    background: rgba(255, 255, 255, 0.72);
  }

  .footer-inner {
    max-width: 72rem;
    margin: 0 auto;
    padding: 1.5rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    font-size: 0.85rem;
    color: var(--b4a-text-subtle);
  }

  .footer-links {
    display: flex;
    flex-wrap: wrap;
    gap: 1.25rem;
  }

  .footer-links a:hover,
  .footer-links gem-link:hover {
    color: var(--b4a-accent);
  }
`;

@layout({
  meta: {
    description:
      'Let any AI agent use your real Chrome, Edge, or Firefox browser via local MCP or CLI Skill, with community Page Tools that cut token usage by up to 78%.',
  },
})
@adoptedStyle(style)
export default class RootLayout extends GemElement {
  @template()
  #content = () => html`
    <header>
      <div class="nav-inner">
        <gem-link class="brand" path="/">
          <span class="brand-mark">B4A</span>
          <span>Browser4Agent</span>
        </gem-link>
        <nav>
          <gem-link path="/market">Page Tools</gem-link>
          <gem-link path="/install">Install</gem-link>
          <a href=${REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
          <gem-link class="nav-cta" path="/install">Get Started</gem-link>
        </nav>
      </div>
    </header>
    <main>
      <gemkit-outlet></gemkit-outlet>
    </main>
    <footer>
      <div class="footer-inner">
        <span>Browser4Agent · Local-first MCP & Page Tools for real browsers · MIT License</span>
        <div class="footer-links">
          <gem-link path="/market">Toolsets Market</gem-link>
          <gem-link path="/install">Install</gem-link>
          <a href=${REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href=${TOOLSETS_REPO_URL} target="_blank" rel="noopener noreferrer">Submit a Toolset</a>
        </div>
      </div>
    </footer>
  `;
}
