'use server';

// 取引チャットの「AI返信候補」：直近のやりとりと車の情報から、返信の文案を3つ作る（送るのは本人が選んでから）。
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { generateWithClaude, isAiEnabled } from '@/lib/ai';
import { maskContacts } from '@/lib/moderation';
import { parseReplyCandidates } from '@/lib/ai-reply';

const SYSTEM = `あなたは中古車の個人売買サイト「BUYMO」の取引チャットで、利用者の返信文を下書きするアシスタントです。
ルール：
- 返信候補を3つ、JSONの文字列配列だけで出力する（例：["…","…","…"]）。前置きや説明は書かない。
- それぞれ1〜3文、丁寧で感じのよい日本語。3つは方向性を変える（例：前向きに応じる／確認の質問をする／日程や条件を提案する）。
- 電話番号・メール・LINE・SNSなどの連絡先の交換や、サイトの外での取引・支払いを提案しない。支払いはBUYMOのエスクロー決済を案内する。
- 価格・走行距離・修復歴など、会話や車の情報にない事実を作らない。分からないことは確認する文にする。
- 値引きの金額や約束は勝手に決めない（「検討します」「ご希望額を教えてください」などにとどめる）。`;

export async function suggestReplies(conversationId: string): Promise<{ candidates?: string[]; error?: string }> {
  if (!isAiEnabled()) return { error: 'AIは準備中です。' };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'ログインしてください。' };

  // 当事者だけ（RLSで読めること＋当事者であることを確認）
  const { data: conv } = await supabase
    .from('conversations')
    .select('id, buyer_id, seller_id, listing_id, case_id')
    .eq('id', conversationId)
    .maybeSingle();
  const c = conv as { id: string; buyer_id: string; seller_id: string; listing_id: string | null; case_id: string | null } | null;
  if (!c || (c.buyer_id !== user.id && c.seller_id !== user.id)) return { error: 'この会話は使えません。' };
  const role = c.buyer_id === user.id ? '買い手（購入を検討している人）' : '売り手（車を出品している人・お店）';

  const svc = createServiceClient();
  const [{ data: msgs }, { data: listing }, { data: kase }] = await Promise.all([
    svc.from('messages').select('sender_id, body, created_at').eq('conversation_id', c.id).order('created_at', { ascending: false }).limit(12),
    c.listing_id
      ? svc.from('listings').select('title, maker, model, year, mileage_km, price, repair_history, shaken_until, prefecture').eq('id', c.listing_id).maybeSingle()
      : Promise.resolve({ data: null }),
    c.case_id ? svc.from('cases').select('title, detail').eq('id', c.case_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const history = ((msgs ?? []) as { sender_id: string; body: string }[]).reverse();
  if (history.length === 0) return { error: 'まだメッセージがありません。最初のひとことは自分で送ってみてください。' };

  const l = listing as Record<string, unknown> | null;
  const carInfo = l
    ? `車：${l.title}（${l.maker} ${l.model}・${l.year}年式・走行${Number(l.mileage_km).toLocaleString('ja-JP')}km・価格${Number(l.price).toLocaleString('ja-JP')}円・修復歴${l.repair_history ? 'あり' : 'なし'}${l.shaken_until ? `・車検${String(l.shaken_until).slice(0, 10)}まで` : ''}・${l.prefecture ?? ''}）`
    : kase
      ? `相談内容：${(kase as { title?: string }).title ?? ''}`
      : '';
  const transcript = history
    .map((m) => `${m.sender_id === user.id ? 'あなた' : '相手'}：${maskContacts(m.body ?? '').slice(0, 400)}`)
    .join('\n');
  const prompt = `あなたの立場：${role}\n${carInfo}\n\n直近のやりとり（古い順）：\n${transcript}\n\n最後のメッセージへの、あなたの返信候補を3つ作ってください。`;

  try {
    const out = await generateWithClaude(prompt, SYSTEM, undefined, 600);
    const candidates = parseReplyCandidates(out).map((s) => maskContacts(s));
    if (candidates.length === 0) return { error: 'うまく作れませんでした。もう一度お試しください。' };
    return { candidates };
  } catch {
    return { error: 'いまは作れませんでした。時間をおいてお試しください。' };
  }
}
