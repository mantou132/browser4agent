import type { ServerContext } from '@mantou/gemkit';
import { redirect } from '@mantou/gemkit';
import { extensionStoreUrl } from '../lib/extension-store';

export const prerender = false;

/** Send desktop browsers straight to their extension store; install.ts is the
 * fallback page when the user agent is mobile or unknown. */
export const load = ({ request }: ServerContext) => {
  const url = extensionStoreUrl(request.headers.get('user-agent') || '');
  if (url) redirect(302, url);
};
