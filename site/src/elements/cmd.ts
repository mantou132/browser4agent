@customElement('app-cmd')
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
    <div class="mt-2.5 flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 font-mono text-[13px]">
      <code class="min-w-0 flex-1 overflow-x-auto whitespace-nowrap text-zinc-900">
        <span class="mr-1.5 font-bold text-teal-700">$</span>${this.command}
      </code>
      <button
        type="button"
        class="shrink-0 cursor-pointer rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-sans text-xs font-medium text-zinc-600 transition hover:border-zinc-400 hover:text-zinc-900"
        @click=${this.#copy}
      >
        ${i18n.get(this.#state.copied ? 'copied' : 'copy')}
      </button>
    </div>
  `;
}
