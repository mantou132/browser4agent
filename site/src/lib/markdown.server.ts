import fs from 'node:fs/promises';
import path from 'node:path';
import { marked } from 'marked';

const renderMarkdown = (source: string) =>
  marked
    .parse(source, { async: false, gfm: true })
    .replaceAll('<table>', '<div class="overflow-x-auto my-4"><table>')
    .replaceAll('</table>', '</table></div>');

export async function renderDoc(file: string): Promise<string> {
  const source = await fs.readFile(path.resolve(file), 'utf8');
  return renderMarkdown(source);
}
