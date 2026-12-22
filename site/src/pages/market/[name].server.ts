import { notFound } from '@mantou/gemkit';
import { fetchToolsetDetail } from '../../lib/market';
import type { ServerContext } from './[name].$types';

export const revalidate = 3600;

export async function load({ params }: ServerContext) {
  let decoded: string;
  try {
    decoded = decodeURIComponent(params.name);
  } catch {
    notFound();
  }
  const detail = await fetchToolsetDetail(decoded);
  if (!detail) notFound();
  return detail;
}
