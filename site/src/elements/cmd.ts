const style = css`
  :scope {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--bg-2);
    font: 13px var(--mono);
  }
  code {
    flex: 1;
    overflow-x: auto;
    white-space: nowrap;
    color: var(--text);
  }
  code::before {
    content: '$ ';
    color: var(--accent);
    font-weight: 700;
  }
  button {
    padding: 4px 9px;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: var(--bg);
    color: var(--muted);
    font: 12px -apple-system, BlinkMacSystemFont, sans-serif;
    font-weight: 500;
    cursor: pointer;
    flex-shrink: 0;
  }
  button:hover {
    color: var(--text);
    border-color: var(--line-strong);
  }
`;

@customElement('app-cmd')
@adoptedStyle(style)
export class AppCmdElement extends GemElement {
  @attribute command: string;

  #state = createState({ copied: false });

  #copy = async () => {
    try {
      await navigator.clipboard.writeText(this.command);
      this.#state({ copied: true });
      setTimeout(() => this.#state({ copied: false }), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  @template()
  #content = () => html`
    <code>${this.command}</code>
    <button type="button" @click=${this.#copy}>${i18n.get(this.#state.copied ? 'copied' : 'copy')}</button>
  `;
}
