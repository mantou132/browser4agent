import { fetchToolsetList } from '../lib/market';

export const revalidate = 3600;

export async function load() {
  return (await fetchToolsetList()).slice(0, 6);
}
