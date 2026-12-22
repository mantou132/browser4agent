import { fetchToolsetList } from '../../lib/market';

export const revalidate = 3600;

export function load() {
  return fetchToolsetList();
}
