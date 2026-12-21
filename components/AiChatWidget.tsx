'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MessageCircle, X, Send, Loader2, Sparkles } from 'lucide-react';
import { QUICK_REPLIES, DEALER_QUICK_REPLIES, type Audience } from '@/lib/faq';
import { badgeText, labelWithCount } from '@/lib/badge';

type Message = { role: 'user' | 'assistant'; content: string };

/** パスから対象（会員/加盟店）を判定。加盟店サイト(/dealer配下・/hq・/admin)だけ加盟店、それ以外は会員。
 *  ※公開の「加盟店を探す」(/dealers) は一般ページなので会員扱い。 */
function pathAudience(path: string): Audience {
  const p = path || '/';
  if (p === '/dealer' || p.startsWith('/dealer/') || p.startsWith('/hq') || p.startsWith('/admin')) return 'dealer';
  return 'member';
}

const DEALER_CTX = {
  label: '加盟店サポート',
  greeting:
    '加盟店（車のプロ）向けサポートです🔧\n申込・案件の受け方・費用/報酬・出品・スタッフ招待・必要書類など、お気軽にご相談ください。',
  quick: DEALER_QUICK_REPLIES,
};

/** 現在のページからAIの文脈（ラベル・あいさつ・質問例）を決める。 */
function pageContext(path: string): { label: string; greeting: string; quick: string[] } {
  const p = path || '/';
  if (p.startsWith('/sell') || p.includes('appraisal') || p.includes('valuation'))
    return { label: '車を売る・査定ページ', greeting: '車の売却・査定についてサポートします🚗\n「査定の流れ」「写真のコツ」などお気軽にどうぞ。',
      quick: ['車検証はどこを撮ればいい？', '査定方法の違いは？（オンライン/出張/店舗）', '修復歴ってなに？', 'だいたいいくらで売れる？'] };
  if (p.startsWith('/loan'))
    return { label: 'ローンページ', greeting: 'ローン（仮審査）についてサポートします。',
      quick: ['審査の流れは？', '必要なものは？', '月々いくらになる？', '頭金は必要？'] };
  if (p.startsWith('/dealer') || p.startsWith('/dealers'))
    return { label: '加盟店・車のプロページ', greeting: '加盟店（車のプロ）についてサポートします。',
      quick: ['加盟店になるには？', '案件はどう受ける？', '費用・報酬は？', '自分の店舗ページは作れる？'] };
  if (p.startsWith('/escrow') || p.startsWith('/transfer') || p.startsWith('/transport'))
    return { label: 'サービス（エスクロー/名義変更/陸送）ページ', greeting: 'エスクロー・名義変更・陸送についてサポートします。',
      quick: ['エスクローって安全？', '名義変更の費用は？', '陸送はいくら？', '手続きの流れは？'] };
  if (p.startsWith('/listings') || p === '/genre' || p === '/area')
    return { label: '車を買うページ', greeting: '車探し・購入についてサポートします🚗',
      quick: ['総額の内訳を教えて', '保証は付く？', 'ローンの月々は？', '名義変更や陸送は？'] };
  return { label: 'トップ/一般', greeting: 'こんにちは！BUYMO サポートです🚗\n買取・販売・エスクロー・手数料など、お気軽にご質問ください。',
    quick: QUICK_REPLIES };
}

export function AiChatWidget() {
  const pathname = usePathname() || '/';
  const pageCtx = useMemo(() => pageContext(pathname), [pathname]);
  // 対象（会員/加盟店）はパス文脈で自動判定。一般サイト＝会員、加盟店サイト(/dealer・/hq・/admin)＝加盟店。手動切替は行わない。
  const audience = useMemo<Audience>(() => pathAudience(pathname), [pathname]);
  // 会員＝ページ文脈、加盟店＝加盟店サポート文脈
  const ctx = audience === 'dealer' ? DEALER_CTX : pageCtx;
  const [open, setOpen] = useState(false);
  const [nudge, setNudge] = useState(false); // チャットに気づいてもらう誘導（吹き出し）
  const [messages, setMessages] = useState<Message[]>([{ role: 'assistant', content: ctx.greeting }]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  // 会話に合わせてAIが提案する選択肢ボタン（最新の返答に対して表示）
  const [suggestions, setSuggestions] = useState<string[]>([]);
  // よくある質問の「いいえ」などから開かれたときに、最初に聞く質問
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  // 未読バッジ：まだ見ていないサポートの返答の数（あいさつを含む）。開いたら既読。
  // 一度開いたあいさつは、ページを移っても未読に戻さない（セッション中）。読み込むまでは出さない。
  const [readCount, setReadCount] = useState<number | null>(null);
  const assistantCount = messages.filter((m) => m.role === 'assistant').length;
  // 日本語入力（IME）変換中かどうか。変換確定のEnterで誤送信しないために使う。
  const composingRef = useRef(false);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem('buymo_chat_seen') === '1'; } catch {}
    setReadCount((v) => v ?? (seen ? 1 : 0));
  }, []);
  useEffect(() => {
    if (!open) return;
    setReadCount(assistantCount);
    try { sessionStorage.setItem('buymo_chat_seen', '1'); } catch {}
  }, [open, assistantCount]);
  const unread = !open && readCount !== null ? Math.max(0, assistantCount - readCount) : 0;
  // スマホでメッセージ（取引相手とのチャット）を開いているときは、閉じたボタンを出さない（入力欄・送信ボタンに重ねない）
  const onThread = /^\/messages\/[^/]+$/.test(pathname);

  // メール等からの ?chat=open（または chat=1）でチャットを自動的に開く
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const v = new URLSearchParams(window.location.search).get('chat');
      if (v === 'open' || v === '1') setOpen(true);
    } catch {}
  }, []);

  // ページ内のボタン（よくある質問の「いいえ → AIチャットで聞く」など）からチャットを開く。
  // window.dispatchEvent(new CustomEvent('buymo:open-chat', { detail: { question } }))
  useEffect(() => {
    function onOpen(e: Event) {
      const q = (e as CustomEvent<{ question?: string }>).detail?.question;
      setOpen(true);
      setNudge(false);
      if (q) setPendingQuestion(q);
    }
    window.addEventListener('buymo:open-chat', onOpen);
    return () => window.removeEventListener('buymo:open-chat', onOpen);
  }, []);

  // 初回だけ、少ししてから吹き出しで「チャットできます」と誘導（セッション中1回）。
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try { if (sessionStorage.getItem('buymo_chat_hinted') === '1') return; } catch {}
    const t = setTimeout(() => {
      setNudge(true);
      try { sessionStorage.setItem('buymo_chat_hinted', '1'); } catch {}
    }, 3500);
    return () => clearTimeout(t);
  }, []);

  // 開いたら誘導は消す。表示後は一定時間で自動で引っ込める。
  useEffect(() => { if (open) setNudge(false); }, [open]);
  useEffect(() => {
    if (!nudge) return;
    const t = setTimeout(() => setNudge(false), 12000);
    return () => clearTimeout(t);
  }, [nudge]);

  // まだ会話していなければ、文脈に合わせてあいさつ・質問例を更新
  useEffect(() => {
    setMessages((prev) => (prev.length === 1 && prev[0].role === 'assistant' ? [{ role: 'assistant', content: ctx.greeting }] : prev));
  }, [ctx.greeting]);

  async function send(text?: string) {
    const msg = (text ?? input).trim();
    if (!msg || loading) return;

    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: 'user', content: msg }]);
    setInput('');
    setSuggestions([]); // 新しい質問を送ったら前の提案ボタンは消す
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg, history, context: ctx.label, audience }),
      });
      const data = (await res.json()) as { reply?: string; suggestions?: string[] };
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.reply ?? '申し訳ありません。回答できませんでした。' },
      ]);
      setSuggestions(Array.isArray(data.suggestions) ? data.suggestions.slice(0, 4) : []);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: '申し訳ありません。エラーが発生しました。お問い合わせフォームからご連絡ください。' },
      ]);
    } finally {
      setLoading(false);
    }
  }

  // 引き継いだ質問を、チャットが開いたら自動で送る
  useEffect(() => {
    if (!open || !pendingQuestion || loading) return;
    const q = pendingQuestion;
    setPendingQuestion(null);
    void send(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pendingQuestion, loading]);

  // AIで解決しないとき：会話の内容を引き継いで担当スタッフへのお問い合わせに進む
  function toStaff() {
    try {
      const log = messages
        .filter((m, i) => !(i === 0 && m.role === 'assistant'))
        .map((m) => `${m.role === 'user' ? 'お客様' : 'AI'}：${m.content}`)
        .join('\n');
      sessionStorage.setItem('buymo_chat_transcript', log.slice(0, 3000));
    } catch {}
    setOpen(false);
    window.location.href = '/contact?from=chat';
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // IME変換中（日本語の変換確定）のEnterでは送信しない。
    // 変換が未確定のうちは文章を打ち続けられ、確定後のEnterのみ送信される。
    if (
      e.key === 'Enter' &&
      !e.shiftKey &&
      !composingRef.current &&
      !e.nativeEvent.isComposing &&
      (e.nativeEvent as unknown as { keyCode?: number }).keyCode !== 229
    ) {
      e.preventDefault();
      void send();
    }
  }

  return (
    // data-chat-widget / data-open：出品の写真フロー表示中は、閉じたボタンを隠す（globals.css）
    // 位置：スマホは下部メニュー（高さ --bottom-nav-h）と比較バー（--compare-bar-h）のすぐ上。z-40：モーダル（z-50 以上）より下
    <div data-chat-widget data-open={open ? 'true' : 'false'}
      className={`fixed bottom-[calc(var(--bottom-nav-h,7.25rem)+var(--compare-bar-h,0px)+0.75rem)] right-4 z-40 flex flex-col items-end sm:bottom-[calc(var(--compare-bar-h,0px)+1.5rem)] ${!open && onThread ? 'max-sm:hidden' : ''}`}>
      {open && (
        <div className="mb-3 flex h-[min(70dvh,520px)] max-h-[calc(100dvh-var(--bottom-nav-h,7.25rem)-var(--compare-bar-h,0px)-9rem)] w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
          {/* Header */}
          <div className="bg-gradient-to-r from-navy-600 to-navy-500 px-4 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15"><Sparkles className="h-4 w-4 text-white" /></span>
                <div>
                  <p className="text-sm font-bold leading-none text-white">BUYMO サポート</p>
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-white/80"><span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />{audience === 'dealer' ? '加盟店モード' : '会員モード'}・すぐに回答</p>
                </div>
              </div>
              <button onClick={() => setOpen(false)} className="text-white/80 hover:text-white" aria-label="チャットを閉じる">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-relaxed ${m.role === 'user' ? 'bg-navy-600 text-white' : 'border border-slate-200 bg-white text-slate-800'}`}>
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-slate-200 bg-white px-3 py-2"><Loader2 className="h-4 w-4 animate-spin text-slate-400" /></div>
              </div>
            )}

            {/* 会話に合わせた提案ボタン（AIが最新返答に付けた選択肢・最初は無し） */}
            {suggestions.length > 0 && !loading && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {suggestions.map((q) => (
                  <button key={q} onClick={() => void send(q)} className="rounded-full border border-navy-200 bg-white px-3 py-1.5 text-left text-xs font-bold text-navy-700 transition hover:border-navy-400 hover:bg-navy-50">
                    {q}
                  </button>
                ))}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* 解決しないとき：担当スタッフにつなぐ（会話の内容は自動で引き継ぐ） */}
          {messages.length > 1 && (
            <div className="border-t border-slate-100 bg-amber-50 px-3 py-2 text-center">
              <button onClick={toStaff} className="text-xs font-black text-amber-800 hover:underline">
                解決しない → 担当スタッフにつなぐ（会話の内容を引き継ぎます）
              </button>
            </div>
          )}

          {/* お問い合わせ導線 */}
          <div className="flex items-center justify-center gap-3 border-t border-slate-100 bg-white px-3 py-1.5 text-[11px] font-bold">
            {audience === 'dealer' ? (
              <>
                <Link href="/dealer/dashboard" onClick={() => setOpen(false)} className="text-gold-600 hover:underline">ダッシュボード</Link>
                <span className="text-slate-300">|</span>
                <Link href="/dealer" onClick={() => setOpen(false)} className="text-accent-600 hover:underline">加盟店申込</Link>
                <span className="text-slate-300">|</span>
                <Link href="/contact" onClick={() => setOpen(false)} className="text-accent-600 hover:underline">お問い合わせ</Link>
              </>
            ) : (
              <>
                <Link href="/listings/valuation" onClick={() => setOpen(false)} className="text-gold-600 hover:underline">無料査定</Link>
                <span className="text-slate-300">|</span>
                <Link href="/contact" onClick={() => setOpen(false)} className="text-accent-600 hover:underline">お問い合わせ</Link>
                <span className="text-slate-300">|</span>
                <Link href="/sell" onClick={() => setOpen(false)} className="text-accent-600 hover:underline">出品する</Link>
              </>
            )}
          </div>

          {/* Input */}
          <div className="flex items-end gap-2 border-t border-slate-100 bg-white p-3">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              onCompositionStart={() => { composingRef.current = true; }}
              onCompositionEnd={() => { composingRef.current = false; }}
              rows={1}
              placeholder="メッセージを入力（Shift+Enterで改行）..."
              className="flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-navy-400"
            />
            <button onClick={() => void send()} disabled={!input.trim() || loading} className="rounded-xl bg-navy-600 p-2 text-white hover:bg-navy-700 disabled:opacity-40" aria-label="送信">
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* 気づいてもらう吹き出し（初回のみ） */}
      {!open && nudge && (
        <div className="mb-2 flex max-w-[16rem] items-start gap-1.5 rounded-2xl bg-navy-700 px-3 py-2 text-xs font-bold text-white shadow-lg motion-safe:animate-[fadeInUp_0.3s_ease-out]">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-300" />
          <span>ご質問はチャットへ！AIがすぐ回答します🚗</span>
          <button onClick={() => setNudge(false)} className="-mr-1 ml-0.5 shrink-0 text-white/70 hover:text-white" aria-label="閉じる"><X className="h-3 w-3" /></button>
        </div>
      )}

      <div className="relative">
        {/* 波紋（閉じている間だけ・控えめ） */}
        {!open && <span className="pointer-events-none absolute inset-0 rounded-full bg-navy-500/40 motion-safe:animate-ping" />}
        <button
          onClick={() => { setOpen((v) => !v); setNudge(false); }}
          className={`relative flex h-14 w-14 items-center justify-center rounded-full bg-navy-600 text-white shadow-lg transition hover:bg-navy-700 ${!open && nudge ? 'motion-safe:animate-bounce' : ''}`}
          aria-label={open ? 'サポートチャットを閉じる' : labelWithCount('サポートチャットを開く', '未読', unread)}
          aria-expanded={open}
        >
          {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
          {badgeText(unread) && (
            <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold-500 px-1 text-[9px] font-black text-navy-900 ring-2 ring-white">{badgeText(unread)}</span>
          )}
        </button>
      </div>
    </div>
  );
}
