import { adoptedStyle, css, GemElement, html, property, template } from '@mantou/gem';
import { type ErrorData, page } from '@mantou/gemkit';

const style = css`
  :scope {
    display: block;
    text-align: center;
    padding: 5rem 1rem;
  }

  .code {
    font-size: 3.5rem;
    font-weight: 800;
    color: var(--b4a-accent);
    letter-spacing: -0.04em;
  }

  h1 {
    margin: 0.5rem 0 0.75rem;
    font-size: 1.5rem;
  }

  p {
    color: var(--b4a-text-muted);
    margin: 0 0 1.75rem;
  }

  .actions {
    display: inline-flex;
    gap: 0.75rem;
  }

  gem-link {
    padding: 0.6rem 1.2rem;
    border-radius: 0.6rem;
    font-weight: 600;
    font-size: 0.92rem;
    background: var(--b4a-accent);
    color: #fff;
  }

  gem-link.secondary {
    background: var(--b4a-surface);
    color: var(--b4a-text);
    border: 1px solid var(--b4a-border);
  }
`;

@page('Not Found')
@adoptedStyle(style)
export default class ErrorPage extends GemElement {
  @property data?: ErrorData;

  @template()
  #content = () => html`
    <div class="code">${this.data?.status ?? 404}</div>
    <h1>${this.data?.message || 'Page not found'}</h1>
    <p>The page or toolset you requested could not be found.</p>
    <div class="actions">
      <gem-link path="/">Back Home</gem-link>
      <gem-link class="secondary" path="/market">Browse Page Tools</gem-link>
    </div>
  `;
}
