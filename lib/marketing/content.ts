// 買取集客の文面づくり（Claude で下書きを作る）と、お客様向け文面のルールチェック。
//
// ルール（すべてのチャネル共通）
// - お客様向けの文面に「AI」という言葉を使わない
// - 「本部」ではなく「担当者」
// - 架空の買取実績・お客様の声・金額を作らない（実績は管理画面で入力された実データだけを使う）
// - 誇大表現（業界No.1・必ず高く など）を使わない
// - 電話は 050-1721-5674（24時間受付）、LINE は https://lin.ee/XgqhlBu
import { generateWithClaude, aiChatModel, isAiEnabled } from '@/lib/ai';
import { KAITORI_GENRES, KAITORI_ORIGIN, PUBLISHED_GENRES } from '@/lib/kaitori-genres';
import type { GbpPostPayload, GbpQaPayload, InstagramPayload, KaitoriColumnPayload, ReviewReplyPayload } from '@/lib/marketing/drafts';

export const LINE_URL = 'https://lin.ee/XgqhlBu';
export const TEL = '050-1721-5674';

/** お客様向け文面のルール違反を返す（空なら問題なし） */
export function ruleViolations(text: string): string[] {
  const v: string[] = [];
  const plain = text.replace(/<[^>]+>/g, ' ');
  if (/(^|[^A-Za-z])AI([^A-Za-z]|$)/.test(plain)) v.push('「AI」という言葉が入っています');
  if (plain.includes('本部')) v.push('「本部」が入っています（「担当者」に）');
  if (/(業界|日本|地域)\s*(No\.?\s*1|ナンバーワン|一位|1位)|必ず高く|絶対に高く|最高値保証/.test(plain)) v.push('誇大表現が入っています');
  if (/\d{2,4}-\d{2,4}-\d{3,4}/.test(plain.replace(/050-1721-5674/g, ''))) v.push('案内用以外の電話番号が入っています');
  return v;
}

function stripFences(s: string): string {
  return s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
}

export function parseJson<T>(text: string): T | null {
  const t = stripFences(text.trim());
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b + 1)) as T; } catch { return null; }
}

/** 本文HTMLを許可したタグだけに絞る（属性は href だけ・サイト内のリンクだけ） */
export function sanitizeArticleHtml(html: string): string {
  const allowed = new Set(['p', 'h2', 'h3', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'strong', 'a', 'div', 'br']);
  return html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '')
    .replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (m, tag: string, attrs: string) => {
      const t = tag.toLowerCase();
      if (!allowed.has(t)) return '';
      if (m.startsWith('</')) return `</${t}>`;
      if (t === 'a') {
        const href = (attrs.match(/href\s*=\s*"([^"]*)"/i) ?? [])[1] ?? '';
        const ok = /^\/[a-z0-9/_-]*$/i.test(href) || href.startsWith(KAITORI_ORIGIN) || href.startsWith('https://haisha.buymo.me') || href === LINE_URL;
        return ok ? `<a href="${href}">` : '<a>';
      }
      if (t === 'div' && /class\s*=\s*"answer"/.test(attrs)) return '<div class="answer">';
      return `<${t}>`;
    });
}

export function slugify(title: string, date = new Date()): string {
  const d = new Date(date.getTime() + 9 * 3600_000).toISOString().slice(0, 10).replace(/-/g, '');
  return `kaitori-${d}-${Math.random().toString(36).slice(2, 6)}`;
}

/** 週ごとに順番にジャンルを回す（同じジャンルが続かないように） */
export function genreForWeek(date = new Date()): (typeof KAITORI_GENRES)[number] {
  const week = Math.floor(date.getTime() / (7 * 86_400_000));
  return PUBLISHED_GENRES[week % PUBLISHED_GENRES.length];
}

const SYSTEM = [
  'あなたは自動車買取サービス「BUYMO（バイモ）」の編集担当です。運営は合同会社アイズ（福島県いわき市）。全国対応の車買取。',
  '読者は車を売ろうか迷っている一般の方。正確で、分かりやすく、押し売りしない文章を書く。',
  '禁止：「AI」という言葉／「本部」（担当者と書く）／架空の買取実績・お客様の声・具体的な買取金額の断定／誇大表現（業界No.1・必ず高く 等）／他社の誹謗。',
  `連絡先を書くときは 電話 ${TEL}（24時間受付）と LINE ${LINE_URL} だけを使う。`,
  '相場や制度（自動車税・リサイクル料金・名義変更など）は一般的な説明にとどめ、断定できない数字は「目安」「状況による」と書く。',
].join('\n');

/** 買取コラム（kaitori.buymo.me/column）。ジャンルLPへの内部リンク・FAQ・結論ブロックを入れる（SEO/LLMO）。 */
export async function draftKaitoriColumn(opts: { genreSlug?: string; topic?: string } = {}): Promise<KaitoriColumnPayload> {
  const g = (opts.genreSlug && KAITORI_GENRES.find((x) => x.slug === opts.genreSlug)) || genreForWeek();
  const links = PUBLISHED_GENRES.map((x) => `- ${x.label}の買取：${KAITORI_ORIGIN}/${x.slug}`).join('\n');
  const prompt = [
    `テーマ：${opts.topic || `${g.label}を売るときに知っておきたいこと（査定のポイント・高く売るコツ・手続き）`}`,
    `主に案内するジャンル：${g.label}（${KAITORI_ORIGIN}/${g.slug}）`,
    '',
    '条件：',
    '- 2,000〜3,000字。見出し（h2/h3）で整理し、検索する人の疑問に順番に答える。',
    '- 冒頭に <div class="answer">結論：…</div> で要点を2〜3文。',
    '- 本文中に、関係するジャンル別ページへのリンクを2〜4か所、自然な文脈で入れる（<a href="URL">文字</a>）。使えるURLは次だけ：',
    links,
    `- 最後の段落で、かんたん査定（${KAITORI_ORIGIN}/ の「かんたん査定」）への案内を1回だけ。`,
    '- よくある質問を3〜5個（本文とは別に faqs に入れる。答えは2〜3文）。',
    '- 使ってよいタグ：<p><h2><h3><ul><ol><li><table><tr><th><td><strong><a><div class="answer">',
    '',
    '出力は次のJSONだけ（前後に説明を付けない）：',
    '{"title":"32文字前後・検索キーワードを含む","meta":"120文字以内の説明文","keywords":["…"],"html":"本文HTML","faqs":[{"q":"…","a":"…"}]}',
  ].join('\n');
  const raw = await generateWithClaude(prompt, SYSTEM, aiChatModel(), 8000);
  const j = parseJson<{ title?: string; meta?: string; html?: string; faqs?: { q?: string; a?: string }[]; keywords?: string[] }>(raw);
  if (!j?.title || !j.html) throw new Error('コラムの生成結果を読み取れませんでした');
  return {
    slug: slugify(j.title),
    title: String(j.title).slice(0, 80),
    meta: String(j.meta ?? '').slice(0, 160),
    html: sanitizeArticleHtml(String(j.html)),
    genre: g.slug,
    faqs: (j.faqs ?? []).filter((f) => f?.q && f?.a).slice(0, 6).map((f) => ({ q: String(f.q).slice(0, 120), a: String(f.a).slice(0, 400) })),
    keywords: (j.keywords ?? []).map(String).slice(0, 10),
  };
}

/** Instagram 投稿（コラムの要約、または管理画面で入力された実際の買取実績から） */
export async function draftInstagram(src: { kind: 'column'; title: string; meta: string; url: string; imageUrl?: string | null } | { kind: 'deal'; car: string; year?: string; mileage?: string; price?: string; note?: string; imageUrl?: string | null }): Promise<InstagramPayload> {
  const base = src.kind === 'column'
    ? `次のコラムを紹介する投稿。タイトル：${src.title}／要約：${src.meta}／リンクはプロフィールから（${src.url}）。`
    : `次の実際の買取実績を紹介する投稿（入力された事実だけを使い、数字や感想を足さない）。車種：${src.car}${src.year ? `／年式：${src.year}` : ''}${src.mileage ? `／走行：${src.mileage}` : ''}${src.price ? `／買取額：${src.price}` : ''}${src.note ? `／メモ：${src.note}` : ''}`;
  const prompt = `${base}\n条件：キャプションは150〜300字、親しみやすく、絵文字は2個まで。最後に「査定はプロフィールのリンクから。LINEでも相談できます」と案内。ハッシュタグは日本語中心に8〜12個（#車買取 #愛車売却 など）。\n出力はJSONだけ：{"caption":"…","hashtags":["車買取","…"]}`;
  const j = parseJson<{ caption?: string; hashtags?: string[] }>(await generateWithClaude(prompt, SYSTEM, undefined, 1200));
  if (!j?.caption) throw new Error('Instagram の文面を読み取れませんでした');
  return {
    caption: String(j.caption).slice(0, 2000),
    hashtags: (j.hashtags ?? []).map((h) => String(h).replace(/^#/, '').trim()).filter(Boolean).slice(0, 15),
    imageUrl: src.imageUrl ?? null,
    link: src.kind === 'column' ? src.url : KAITORI_ORIGIN,
    from: src.kind,
  };
}

/** Googleビジネスプロフィールの週次投稿（最新情報） */
export async function draftGbpPost(opts: { theme?: string; columnUrl?: string; columnTitle?: string; imageUrl?: string | null } = {}): Promise<GbpPostPayload> {
  const g = genreForWeek();
  const theme = opts.theme || (opts.columnTitle ? `新しいコラム「${opts.columnTitle}」の紹介` : `${g.label}の買取の案内`);
  const prompt = `Googleビジネスプロフィールの「最新情報」投稿を書く。テーマ：${theme}。条件：200〜400字、地域の方にも分かる言葉で、無料査定・出張引取・手続き代行に触れる。電話やURLは本文に書かない（ボタンで案内する）。出力はJSONだけ：{"summary":"…"}`;
  const j = parseJson<{ summary?: string }>(await generateWithClaude(prompt, SYSTEM, undefined, 1000));
  if (!j?.summary) throw new Error('投稿文を読み取れませんでした');
  return { summary: String(j.summary).slice(0, 1400), ctaUrl: opts.columnUrl || `${KAITORI_ORIGIN}/${g.slug}`, imageUrl: opts.imageUrl ?? null };
}

/** Googleビジネスプロフィールの Q&A（よくある質問の下書き） */
export async function draftGbpQas(n = 3): Promise<GbpQaPayload[]> {
  const prompt = `車買取で、お客様がGoogleマップで質問しそうなことと、その回答を${n}組。回答は2〜3文、具体的に（無料査定・出張・必要書類・入金時期・ローン中の車など）。出力はJSONだけ：{"items":[{"question":"…","answer":"…"}]}`;
  const j = parseJson<{ items?: { question?: string; answer?: string }[] }>(await generateWithClaude(prompt, SYSTEM, undefined, 1500));
  return (j?.items ?? []).filter((x) => x?.question && x?.answer).slice(0, n).map((x) => ({ question: String(x.question).slice(0, 200), answer: String(x.answer).slice(0, 600) }));
}

/** 口コミへの返信案（評価に合わせた丁寧な返信。個人情報・取引内容の詳細は書かない） */
export async function draftReviewReply(r: { reviewer?: string | null; rating?: number | null; text: string }): Promise<string> {
  const prompt = [
    `Googleの口コミへの返信を書く。評価：${r.rating ?? '不明'}／5。投稿者：${r.reviewer || 'お客様'}。`,
    `口コミ本文：「${r.text.slice(0, 1500)}」`,
    '条件：150〜300字。お礼から始める。具体的な指摘には事実確認と改善の姿勢を示し、言い訳しない。評価が低い場合は、お電話（050-1721-5674）で詳しく伺いたい旨を添える。個人名・取引金額・車両の詳細など個人が特定される情報は書かない。署名は「BUYMO 担当者」。',
    '出力はJSONだけ：{"reply":"…"}',
  ].join('\n');
  const j = parseJson<{ reply?: string }>(await generateWithClaude(prompt, SYSTEM, undefined, 1000));
  if (!j?.reply) throw new Error('返信案を読み取れませんでした');
  return String(j.reply).slice(0, 2000);
}

export function aiReady(): boolean {
  return isAiEnabled();
}

export type { ReviewReplyPayload };
