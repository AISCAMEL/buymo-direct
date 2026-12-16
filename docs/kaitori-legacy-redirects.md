# 旧・車買取サイト（kaitori.carmelonline.jp）→ BUYMO 車買取（kaitori.buymo.me）の引き継ぎ

設定の正本は `lib/kaitori-legacy.ts`（テスト：`tests/kaitori-legacy.test.ts`）。この表を変えるときは、先にそちらを直す。

## 旧 → 新の対応表

| 旧URL（kaitori.carmelonline.jp） | 扱い | 新URL | 理由 |
|---|---|---|---|
| `/` | 301 | https://kaitori.buymo.me/ | 旧トップ（車買取ならカーメル）→ 新トップ |
| `/index.php` | 301 | https://kaitori.buymo.me/ | WordPress のトップの別URL |
| `/index.html` | 301 | https://kaitori.buymo.me/ | トップの別URL |
| `/sitemap.xml` | 301 | https://kaitori.buymo.me/sitemap.xml | サイトマップ同士 |
| `/wp-sitemap.xml` | 301 | https://kaitori.buymo.me/sitemap.xml | WordPress 標準のサイトマップ |
| `/archives/109`（メンテナンスノートを用意しておく） | **410** | — | 同じ内容の新ページが無い。トップへ送るとソフト404扱いになるため送らない |
| 上記以外の旧パス | **410** | — | 対応ページが確認できない。新ページを作ったら表に追加して 301 にする |

旧パスの洗い出しに使えた情報：検索結果に出ている旧URL（`/`、`/archives/109`）。旧サイト（WordPress）のソース・旧サイトマップ・アクセスログは、このリポジトリと Vercel には無く、確認できていない。
旧サイトのサーバー（または管理画面）で旧サイトマップ・記事一覧を出せる場合は、その一覧で表を見直す。

## 転送が働く条件

旧ドメインがどこを向いているかで、設定する場所が変わる。

### A. 旧ドメインをこのサイト（Vercel の buymo-direct）に向ける（推奨）

コード側（`next.config.ts` の redirects・`middleware.ts` の 410）は設定済み。次の操作だけで、上の表のとおりに動く。

1. Vercel → buymo-direct → Settings → Domains → `kaitori.carmelonline.jp` を追加（Redirect は設定しない。表示どおりに追加するだけ）
2. carmelonline.jp の DNS で `kaitori` を Vercel が示す値（CNAME）に変更する。Vercel に TXT での確認を求められたら、その値も DNS に追加する
3. 反映後、`https://kaitori.carmelonline.jp/` が 301 で `https://kaitori.buymo.me/` へ、`/archives/109` が 410 になることを確認する

### B. 旧ドメインを今のサーバーのまま転送する

今の転送設定を、上の表と同じ内容に書き換える。nginx の例：

```nginx
server {
  server_name kaitori.carmelonline.jp;
  location = /              { return 301 https://kaitori.buymo.me/; }
  location = /index.php     { return 301 https://kaitori.buymo.me/; }
  location = /index.html    { return 301 https://kaitori.buymo.me/; }
  location = /sitemap.xml   { return 301 https://kaitori.buymo.me/sitemap.xml; }
  location = /wp-sitemap.xml { return 301 https://kaitori.buymo.me/sitemap.xml; }
  location / { return 410; }
}
```

## 転送後に検索エンジンでやること

- Google Search Console：`kaitori.buymo.me` のプロパティで `https://kaitori.buymo.me/sitemap.xml` を送信し、トップと主要ページの「インデックス登録をリクエスト」。旧ドメインのプロパティがあれば「アドレス変更」ツールで新ドメインを指定する
- Bing Webmaster Tools：同じくサイトマップ送信と URL 送信（「サイトの移動」機能があれば旧→新を登録）
- 検索結果のタイトルは、検索エンジンが旧URLと新URLを再クロールするまで変わらない（数日〜数週間かかることがある）
