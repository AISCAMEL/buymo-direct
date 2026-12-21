import { defineConfig } from 'playwright/test';

// 取引メッセージ画面の E2E。Supabase は手元の偽サーバー（tests/e2e-messages/mock-supabase.mjs）につなぐので、
// 本番のデータ・実在の相手には一切触れない。実行：npm run test:e2e:messages（ビルド込みで数分）
const MOCK = 'http://127.0.0.1:54399';

export default defineConfig({
  testDir: './tests/e2e-messages',
  outputDir: './.preview/e2e-messages',
  workers: 1, // 偽サーバーの状態を共有するため
  use: {
    baseURL: 'http://localhost:3199',
    screenshot: 'only-on-failure',
    // 別の場所の Chromium を使うとき（例：クラウドの開発環境）
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined },
  },
  webServer: [
    { command: 'node tests/e2e-messages/mock-supabase.mjs', url: `${MOCK}/__state`, reuseExistingServer: false },
    {
      // E2E_SKIP_BUILD=1：直前にこの設定でビルド済みなら、テストだけやり直す
      command: `${process.env.E2E_SKIP_BUILD ? '' : 'npx next build && '}npx next start -p 3199`,
      url: 'http://localhost:3199/login',
      reuseExistingServer: false,
      timeout: 600_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: MOCK,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'mock-anon-key',
        SUPABASE_SERVICE_ROLE_KEY: 'mock-service-key',
        NEXT_PUBLIC_SITE_URL: 'http://localhost:3199',
        // 手元の .env に本物の値があっても使わない（外部へ通知・接続しない）
        LINE_MESSAGING_ACCESS_TOKEN: '',
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: '',
        VAPID_PRIVATE_KEY: '',
        SUPABASE_DB_URL: '',
        ANTHROPIC_API_KEY: '',
      },
    },
  ],
});
