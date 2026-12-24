const cache = new Map<string, TemplateStringsArray>();

/** 将服务端生成的 HTML 作为没有绑定的静态模版渲染，确保 SSR 与水合一致 */
export function htmlTemplate(content: string) {
  let strings = cache.get(content);
  if (!strings) {
    strings = Object.assign([content], { raw: [content] });
    cache.set(content, strings);
  }
  return html(strings);
}
