// IndexNow（Bing・Yandex・Naver など）へ、本番サイトマップの URL をまとめて知らせる。手動実行専用。
//   npm run indexnow -- --dry-run         送信せず、対象の URL だけ確認
//   npm run indexnow                      サイトマップの全 URL を 1 回送信
//   npm run indexnow -- /questions /fc    指定したページだけ送信
// GitHub からは Actions →「IndexNow」→ Run workflow。ビルド・CI・cron からは呼ばない（送りすぎると 429 で拒否される）。
// キーは公開される前提の値（所有確認用）。public/<キー>.txt と必ず同じにする（tests/seo-indexnow.test.ts で確認）。
import { pathToFileURL } from 'node:url';

export const HOST = 'buymo.me';
export const KEY = '9d2a7cca8466c99c45e5be8134b94f86';
export const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
export const ENDPOINT = 'https://api.indexnow.org/indexnow';
const MAX_URLS = 10_000; // IndexNow の 1 回あたりの上限

/** サイトマップの <loc> から、対象ホストの URL だけを重複なしで取り出す。 */
export function urlsFromSitemap(xml) {
  const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1].replaceAll('&amp;', '&'));
  return onlyOwnHost(locs);
}

export function onlyOwnHost(urls) {
  return [...new Set(urls.map((u) => new URL(u, `https://${HOST}`)).filter((u) => u.protocol === 'https:' && u.host === HOST).map((u) => u.href))];
}

export function buildPayload(urlList) {
  return { host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList };
}

async function getText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${url} が ${res.status} を返しました`);
  return res.text();
}

async function main(args) {
  const dryRun = args.includes('--dry-run');
  const picked = args.filter((a) => !a.startsWith('--'));
  const urls = picked.length ? onlyOwnHost(picked) : urlsFromSitemap(await getText(`https://${HOST}/sitemap.xml`));
  if (!urls.length) throw new Error('送信する URL がありません');
  if (urls.length > MAX_URLS) throw new Error(`URL が多すぎます（${urls.length} 件・上限 ${MAX_URLS}）`);

  console.log(`対象 ${urls.length} 件`);
  for (const u of urls) console.log(`  ${u}`);

  // キーファイルが本番に無いまま送ると拒否されるので、先に確かめる
  const key = (await getText(KEY_LOCATION)).trim();
  if (key !== KEY) throw new Error(`${KEY_LOCATION} の中身がキーと一致しません`);
  console.log(`キーファイル OK：${KEY_LOCATION}`);
  if (dryRun) return console.log('--dry-run のため送信しません');

  // 送信は 1 回だけ。失敗しても自動で送り直さない
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(buildPayload(urls)),
    signal: AbortSignal.timeout(30_000),
  });
  const body = (await res.text()).trim();
  const result = `HTTP ${res.status} ${res.statusText}・${urls.length} 件${body ? `・${body.slice(0, 500)}` : ''}`;
  console.log(`IndexNow の結果：${result}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::notice title=IndexNow::${result.replaceAll(/\s+/g, ' ')}`);
  // 200＝受付、202＝受付（キーの確認待ち）
  if (res.status !== 200 && res.status !== 202) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`IndexNow：${e.message}`);
    process.exitCode = 1;
  });
}
