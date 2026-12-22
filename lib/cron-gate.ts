// 定期処理ごとの入り切り。CRON_SECRET を入れても、ここで「動かす」とした処理のほかは何もしない。
// 初めから動くのはステップメールだけ。ほかは環境変数 CRON_ENABLED_JOBS に名前を書いたものだけが動く
// （例：CRON_ENABLED_JOBS=kaitori-remind,inquiries）。「全部」を表す書き方は用意しない。
// 定期処理を増やすときは、必ずここに足す（tests/cron-gate.test.ts が、足し忘れを見つける）。
import { NextResponse } from 'next/server';

export const CRON_JOBS = {
  'step-mail': { path: '/api/cron/step-mail', label: 'ステップメール（車買取）' },
  'alert-check': { path: '/api/alert-check', label: '保存した検索の新着通知' },
  'appointment-reminders': { path: '/api/appointment-reminders', label: '見学・試乗の前日のお知らせ' },
  'lead-campaign': { path: '/api/lead-campaign', label: '掲載店・加盟店などの案内メール' },
  'parts-auction-close': { path: '/api/parts-auction-close', label: 'パーツのオークションの締め切り' },
  'parts-watch-remind': { path: '/api/parts-watch-remind', label: 'ウォッチ中のパーツの終了前のお知らせ' },
  monitor: { path: '/api/cron/monitor', label: 'AI監視（点検と運営への連絡）' },
  'listing-check': { path: '/api/cron/listing-check', label: '出品の自動チェック（伏せ字・非公開・連絡）' },
  inquiries: { path: '/api/cron/inquiries', label: '申込メールなどの再送' },
  'seller-journey': { path: '/api/cron/seller-journey', label: '査定提示〜出品の期限・お知らせ' },
  marketing: { path: '/api/cron/marketing', label: '買取集客（AIの下書き・予約投稿）' },
  'carmel-sync': { path: '/api/integrations/carmel/sync', label: 'カーメルへの申込の再送' },
  'generate-column': { path: '/api/cron/generate-column', label: 'AIコラムの自動公開（Zapier の SNS 投稿を含む）' },
  'kaitori-remind': { path: '/api/cron/kaitori-remind', label: '未対応の申込の通知・提示後の声かけ' },
  'models-refresh': { path: '/api/models/refresh', label: '車名の一覧の更新' },
} as const;
export type CronJobId = keyof typeof CRON_JOBS;
export const CRON_JOB_IDS = Object.keys(CRON_JOBS) as CronJobId[];

/** 初めから動かす定期処理。ここを増やすと、本番で自動的に動き始める */
const ON_BY_DEFAULT: readonly CronJobId[] = ['step-mail'];

type Env = Record<string, string | undefined>;

export function cronJobEnabled(id: CronJobId, env: Env = process.env): boolean {
  if (ON_BY_DEFAULT.includes(id)) return true;
  return (env.CRON_ENABLED_JOBS ?? '').split(',').some((s) => s.trim() === id);
}

/** 秘密鍵での呼び出しを認証したあとに使う。止めてある処理なら「何もしなかった」応答、動かしてよければ null */
export function cronStopped(id: CronJobId, env: Env = process.env): NextResponse | null {
  if (cronJobEnabled(id, env)) return null;
  return NextResponse.json({ ok: true, skipped: true, reason: 'この定期処理は止めてあります（CRON_ENABLED_JOBS にありません）', job: id });
}
