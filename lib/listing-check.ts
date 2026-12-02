// AI出品チェック：出品内容のつじつま・表記・危ない書き込みを点検する（ルールベース・AIキー不要）。
// 出品前（フォーム送信前）と、出品中の毎日の見直し（cron）の両方で使う。
//
// 直し方のルール（決定事項）
//   fix   … 表記の問題。自動で直せる（連絡先の伏せ字化など）。直した内容は記録し出品者に知らせる。
//   ask   … 価格・走行距離・年式・修復歴・車検など取引条件にかかわる事実。出品者に確認を依頼する（勝手に書き換えない）。
//   block … 連絡先の書き込み・相場から極端に外れた価格・手数料回避の誘導。本部の確認が必要。
import { analyzeMessage } from '@/lib/moderation';

export type CheckLevel = 'fix' | 'ask' | 'block';

export type CheckFinding = {
  code: string;
  level: CheckLevel;
  title: string;
  detail: string;
};

export type CheckInput = {
  title?: string | null;
  description?: string | null;
  owner_comment?: string | null;
  maker?: string | null;
  model?: string | null;
  year?: number | null;
  mileage_km?: number | null;
  price?: number | null;
  prefecture?: string | null;
  shaken_until?: string | null;
  repair_history?: boolean | null;
  status?: string | null;
  imageCount?: number;
};

export type CheckContext = {
  /** 同じメーカー・車種（なければメーカー）の出品中の価格の中央値。わからなければ null */
  marketMedian?: number | null;
  /** 判定日（テスト用） */
  now?: Date;
};

const LEVEL_ORDER: Record<CheckLevel, number> = { block: 0, ask: 1, fix: 2 };

export function sortFindings(f: CheckFinding[]): CheckFinding[] {
  return [...f].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}

function man(n: number): string {
  return `${Math.round(n / 1000) / 10}万km`;
}

function yen(n: number): string {
  return `${Math.round(n / 10000).toLocaleString('ja-JP')}万円`;
}

/** 出品1件を点検して、見つかったことを重い順に返す。 */
export function checkListing(input: CheckInput, ctx: CheckContext = {}): CheckFinding[] {
  const now = ctx.now ?? new Date();
  const out: CheckFinding[] = [];
  const nowYear = now.getFullYear();

  // ── 必須項目の抜け（出品者に依頼）
  const missing: string[] = [];
  if (!input.title?.trim()) missing.push('タイトル');
  if (!input.maker?.trim()) missing.push('メーカー');
  if (!input.model?.trim()) missing.push('車種');
  if (!input.year) missing.push('年式');
  if (input.mileage_km == null || Number.isNaN(input.mileage_km)) missing.push('走行距離');
  if (!input.price) missing.push('価格');
  if (!input.prefecture?.trim()) missing.push('地域');
  if (missing.length) {
    out.push({ code: 'missing', level: 'ask', title: '入力されていない項目があります', detail: `${missing.join('・')} を入力してください。` });
  }
  if (input.imageCount != null && input.imageCount < 4) {
    out.push({ code: 'few_photos', level: 'ask', title: '写真が少なめです', detail: `いまの写真は${input.imageCount}枚です。前後左右と内装をあわせて8枚以上あると問い合わせが増えます。` });
  }
  if (!input.description?.trim() || (input.description ?? '').trim().length < 30) {
    out.push({ code: 'short_desc', level: 'ask', title: '説明文が短すぎます', detail: '車の状態・装備・使い方などを30文字以上で書いてください。' });
  }

  // ── 年式と走行距離のつじつま（出品者に確認）
  if (input.year && input.mileage_km != null && input.year <= nowYear) {
    const age = Math.max(1, nowYear - input.year);
    const perYear = input.mileage_km / age;
    if (age >= 3 && perYear < 1500) {
      out.push({ code: 'low_mileage', level: 'ask', title: '走行距離が年式に対して少なすぎる可能性', detail: `年式から${age}年で${man(input.mileage_km)}（1年あたり約${Math.round(perYear).toLocaleString('ja-JP')}km）です。メーター交換歴や入力ミスがないか確認してください。` });
    } else if (perYear > 30000) {
      out.push({ code: 'high_mileage', level: 'ask', title: '走行距離が年式に対して多すぎる可能性', detail: `年式から${age}年で${man(input.mileage_km)}（1年あたり約${Math.round(perYear).toLocaleString('ja-JP')}km）です。桁の入力ミスがないか確認してください。` });
    }
  }
  if (input.year && input.year > nowYear + 1) {
    out.push({ code: 'future_year', level: 'ask', title: '年式が未来の年になっています', detail: `年式 ${input.year} 年を確認してください。` });
  }

  // ── 車検の期限（出品者に確認）
  if (input.shaken_until) {
    const d = new Date(input.shaken_until);
    if (!Number.isNaN(d.getTime()) && d.getTime() < now.getTime()) {
      out.push({ code: 'shaken_expired', level: 'ask', title: '車検の期限が過ぎています', detail: `車検満了日（${input.shaken_until.slice(0, 10)}）が過ぎています。「車検なし」に直すか、期限を更新してください。` });
    }
  }

  // ── 価格と相場（極端なら本部確認、大きく外れていれば出品者に確認）
  if (input.price && ctx.marketMedian && ctx.marketMedian > 0) {
    const r = input.price / ctx.marketMedian;
    if (r < 0.4) {
      out.push({ code: 'price_too_low', level: 'block', title: '価格が相場から極端に安い', detail: `相場の中央値 ${yen(ctx.marketMedian)} に対して ${yen(input.price)} です。入力ミスか、事故・不動などの事情がないか本部で確認します。` });
    } else if (r > 2.5) {
      out.push({ code: 'price_too_high', level: 'ask', title: '価格が相場より大幅に高い', detail: `相場の中央値 ${yen(ctx.marketMedian)} に対して ${yen(input.price)} です。桁の入力ミスがないか確認してください。` });
    }
  }

  // ── 連絡先・手数料回避の書き込み
  const text = [input.title, input.description, input.owner_comment].filter(Boolean).join('\n');
  if (text) {
    const mod = analyzeMessage(text);
    if (mod.level >= 3) {
      out.push({ code: 'fee_avoid', level: 'block', title: 'BUYMOを通さない取引の誘導', detail: `「${mod.reasons.join('・')}」が見つかりました。本部で確認します。` });
    } else if (mod.level >= 2) {
      out.push({ code: 'contact_info', level: 'fix', title: '連絡先の書き込み', detail: '電話番号・メール・LINEなどの連絡先は、安全のため自動で伏せ字にします。やりとりはメッセージでお願いします。' });
    }
  }

  // ── 言い過ぎの表現（表記の修正）
  const hype = text.match(/(絶対|100%|１００％|日本一|業界一|最安値|完全無欠|新車同様|極上中の極上)/);
  if (hype) {
    out.push({ code: 'hype', level: 'fix', title: '言い過ぎの表現', detail: `「${hype[0]}」のような根拠のない表現は避け、事実（整備記録・走行距離・状態）で伝えてください。` });
  }

  return sortFindings(out);
}

export function countByLevel(f: CheckFinding[]): Record<CheckLevel, number> {
  return {
    block: f.filter((x) => x.level === 'block').length,
    ask: f.filter((x) => x.level === 'ask').length,
    fix: f.filter((x) => x.level === 'fix').length,
  };
}

export const LEVEL_LABEL: Record<CheckLevel, string> = {
  block: '本部確認',
  ask: '要確認',
  fix: '表記の修正',
};

/** 本部確認のあいだ非公開にする項目（決定事項：連絡先での誘導・極端な価格） */
export const HIDE_CODES = new Set(['fee_avoid', 'price_too_low']);

export type MarketRow = { maker: string | null; model: string | null; price: number | null };

function median(nums: number[]): number | null {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/**
 * 相場の中央値。同じメーカー・車種が3台以上あればそれを、なければ同じメーカー5台以上を使う。
 * 足りなければ null（価格のチェックはしない）。excludeId は自分自身を除くため。
 */
export function medianFor(rows: (MarketRow & { id?: string })[], maker?: string | null, model?: string | null, excludeId?: string): number | null {
  if (!maker) return null;
  const pool = rows.filter((r) => (!excludeId || r.id !== excludeId) && r.price && r.price > 0 && r.maker === maker);
  const same = pool.filter((r) => model && r.model === model).map((r) => r.price as number);
  if (same.length >= 3) return median(same);
  if (pool.length >= 5) return median(pool.map((r) => r.price as number));
  return null;
}
