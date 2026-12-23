// Toolset IDs hash the Market URL. Every known Market origin is normalized to this
// fixed string before hashing, so the API can move domains without changing stored
// IDs (toolStates / likedToolsets keys). It is only an ID namespace, not fetched.
const MARKET_ID_ORIGIN = 'https://browser4agent-market.709922234.workers.dev';

const PROD_MARKET_API = 'https://browser4agent-market.xianqiao.wang';

// Append the new origin here when the Market API moves again.
const MARKET_ORIGINS = [MARKET_ID_ORIGIN, PROD_MARKET_API];

export const MARKET_API = import.meta.env?.MODE === 'development' ? 'http://127.0.0.1:8787' : PROD_MARKET_API;

function replaceMarketOrigin(url, origin) {
  const from = MARKET_ORIGINS.find((o) => url.startsWith(`${o}/`));
  return from ? `${origin}${url.slice(from.length)}` : url;
}

export const toMarketIdUrl = (url) => replaceMarketOrigin(url, MARKET_ID_ORIGIN);

export const toMarketFetchUrl = (url) => replaceMarketOrigin(url, MARKET_API);
