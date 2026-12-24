import { renderDoc } from '../lib/markdown.server';

export const load = () => renderDoc('../docs/comparison.md');
