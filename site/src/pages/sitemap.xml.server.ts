import { sitemap } from '@mantou/gemkit';
import { languages, localizePath } from '$gemkit/i18n';
import { SITE_ORIGIN } from '../lib/extension-store';
import { fetchToolsetList } from '../lib/market';

export async function GET() {
  const toolsets = await fetchToolsetList();
  const urls: string[] = [];

  for (const lang of languages) {
    urls.push(`${SITE_ORIGIN}${localizePath(lang, '/')}`);
    urls.push(`${SITE_ORIGIN}${localizePath(lang, '/compare')}`);
    urls.push(`${SITE_ORIGIN}${localizePath(lang, '/market')}`);
    for (const ts of toolsets) {
      urls.push(`${SITE_ORIGIN}${localizePath(lang, `/market/${encodeURIComponent(ts.name)}`)}`);
    }
  }

  return sitemap(urls, {
    headers: {
      'cache-control': 'public, max-age=3600',
      'vercel-cdn-cache-control': 's-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
