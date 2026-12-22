'use client';

import { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import { Send, ChevronDown, ImagePlus, FileText, X, Sparkles, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { sendMessage } from '@/app/messages/[id]/actions';
import { suggestReplies } from '@/app/messages/[id]/ai-reply';
import { formatDateTime } from '@/lib/format';
import { mergeMessages, newMessageId, withTimeout } from '@/lib/message-thread';
import { CHAT_ATTACH_ACCEPT, CHAT_ATTACH_HINT, SNIFF_ERROR, chatAttachmentView, chatStorageTarget, checkChatFile, sniffChatFile, type ChatAttachmentKind } from '@/lib/chat-attachment';
import type { Message } from '@/lib/types';

const QUICK_REPLIES: Record<'buyer' | 'seller', string[]> = {
  buyer: [
    'はじめまして。こちらの車両は購入可能でしょうか？',
    '現車確認は可能ですか？ご都合のよい日程を教えてください。',
    '総額（諸費用込み）を教えていただけますか？',
    '値引きのご相談は可能でしょうか？',
  ],
  seller: [
    'お問い合わせありがとうございます。ご不明点があればお気軽にどうぞ。',
    '現車確認は可能です。ご希望の日程を教えてください。',
    '総額のお見積りをお送りします。少々お待ちください。',
    'ご検討のほどよろしくお願いいたします。',
  ],
};

const SEND_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS: Record<ChatAttachmentKind, number> = { image: 60_000, video: 300_000 };
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;

export function MessageThread({
  conversationId,
  currentUserId,
  initialMessages,
  role,
  initialText,
  loadFailed,
}: {
  conversationId: string;
  currentUserId: string;
  initialMessages: Message[];
  role?: 'buyer' | 'seller';
  /** 入力欄に最初から入れておく文面（出品ページの「見に行く」など）。送信はしない */
  initialText?: string;
  /** メッセージの読み込みに失敗した（「まだ無い」と区別する） */
  loadFailed?: boolean;
}) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [text, setText] = useState(initialText ?? '');
  const [sending, setSending] = useState(false);
  // state の反映を待たずに連打を止める
  const sendingRef = useRef(false);
  // 送信中・失敗した1通の番号とアップロード済みの写真・動画。同じ内容の再送では使い回す（二重に届かないように）
  const draftRef = useRef<{ id: string; body: string; file: File | null; url: string | null } | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // AI返信候補
  const [aiCands, setAiCands] = useState<string[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiErr, setAiErr] = useState<string | null>(null);
  const [otherTyping, setOtherTyping] = useState(false);
  const [showNewMsg, setShowNewMsg] = useState(false);

  // 写真・動画の添付
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [attachPreview, setAttachPreview] = useState<string | null>(null);
  const [attachKind, setAttachKind] = useState<ChatAttachmentKind>('image');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const [composerH, setComposerH] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const presenceRef = useRef<RealtimeChannel | null>(null);

  // スマホはページ全体、PC は一覧の枠の中がスクロールする。どちらも「最後の位置と入力欄の上端の差」で判定する
  function isNearBottom() {
    const end = bottomRef.current?.getBoundingClientRect().top;
    const composer = composerRef.current?.getBoundingClientRect().top;
    if (end === undefined || composer === undefined) return true;
    return end - composer < 80;
  }

  function scrollToBottom(behavior: ScrollBehavior = 'smooth') {
    const el = scrollRef.current;
    if (!el) return;
    if (getComputedStyle(el).overflowY === 'visible') bottomRef.current?.scrollIntoView({ behavior, block: 'end' });
    else el.scrollTo({ top: el.scrollHeight, behavior });
  }

  // 入力欄の高さ（スマホでは画面下に固定するので、その分だけ一覧の最後に余白をとる）
  useLayoutEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    const set = () => setComposerH(el.offsetHeight);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 開いたとき：最後のメッセージと入力欄が見える位置へ（余白の高さが決まってから1回だけ）
  const openedRef = useRef(false);
  useEffect(() => {
    if (openedRef.current || composerH === 0) return;
    openedRef.current = true;
    scrollToBottom('instant');
    composerRef.current?.scrollIntoView({ behavior: 'instant', block: 'nearest' });
  }, [composerH]);

  // 画面の描き直しで届いた分も取り込む（Realtime が届かない環境でも表示されるように）
  useEffect(() => {
    setMessages((prev) => mergeMessages(prev, initialMessages));
  }, [initialMessages]);

  // 文面を入れて開いたら、URL の intent は外す（再読み込みで同じ文面が入り直さないように）
  useEffect(() => {
    if (initialText) window.history.replaceState(null, '', window.location.pathname);
  }, [initialText]);

  // 入力欄は内容に合わせて伸ばす（定型文が1行に隠れないように。上限は max-h-32）
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    if (text) el.style.height = `${el.scrollHeight + 2}px`;
  }, [text]);

  useEffect(() => {
    const supabase = createClient();

    const msgChannel = supabase
      .channel(`messages:${conversationId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const msg = payload.new as Message;
          setMessages((prev) => mergeMessages(prev, [msg]));
          if (msg.sender_id !== currentUserId) {
            if (isNearBottom()) {
              setTimeout(() => scrollToBottom(), 50);
            } else {
              setShowNewMsg(true);
            }
          }
        }
      )
      .subscribe();

    const presenceChannel = supabase.channel(`typing:${conversationId}`, {
      config: { presence: { key: currentUserId } },
    });

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState<{ typing: boolean }>();
        const typing = Object.entries(state)
          .filter(([key]) => key !== currentUserId)
          .flatMap(([, v]) => v)
          .some((p) => (p as unknown as { typing: boolean }).typing);
        setOtherTyping(typing);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') await presenceChannel.track({ typing: false });
      });

    presenceRef.current = presenceChannel;

    return () => {
      supabase.removeChannel(msgChannel);
      supabase.removeChannel(presenceChannel);
    };
  }, [conversationId, currentUserId]);

  useEffect(() => {
    const last = messages.at(-1);
    if (last?.sender_id === currentUserId) scrollToBottom();
  }, [messages, currentUserId]);

  const trackTyping = useCallback(async (isTyping: boolean) => {
    const ch = presenceRef.current;
    if (!ch) return;
    // 入力中の表示は補助。失敗しても入力・送信を妨げない
    await ch.track({ typing: isTyping }).catch(() => {});
  }, []);

  function onTextChange(val: string) {
    setText(val);
    setSendError(null);
    setNotice(null);
    trackTyping(true);
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => trackTyping(false), 2000);
  }

  async function onFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = checkChatFile(file);
    if (!check.ok) {
      setSendError(check.error);
      return;
    }
    // 名前や種類だけを変えた別のファイル（実行ファイルなど）を通さない
    const head = await file.slice(0, 64).arrayBuffer().catch(() => null);
    if (!head || sniffChatFile(new Uint8Array(head)) !== check.kind) {
      setSendError(SNIFF_ERROR);
      return;
    }
    setSendError(null);
    if (attachPreview) URL.revokeObjectURL(attachPreview);
    setAttachFile(file);
    setAttachPreview(URL.createObjectURL(file));
    setAttachKind(check.kind);
  }

  function removeAttach() {
    if (attachPreview) URL.revokeObjectURL(attachPreview);
    setAttachFile(null);
    setAttachPreview(null);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    const file = attachFile;
    if ((!body && !file) || sendingRef.current) return;

    sendingRef.current = true;
    setSending(true);
    setSendError(null);
    setNotice(null);
    trackTyping(false);
    if (typingTimeout.current) clearTimeout(typingTimeout.current);

    let draft = draftRef.current;
    if (!draft || draft.body !== body || draft.file !== file) {
      draft = { id: newMessageId(), body, file, url: null };
      draftRef.current = draft;
    }

    // 入力内容は、保存できたと分かるまで消さない
    try {
      if (file && !draft.url) {
        const supabase = createClient();
        const check = checkChatFile(file);
        if (!check.ok) {
          setSendError(check.error);
          return;
        }
        const { bucket, path } = chatStorageTarget(check.kind, check.ext, { conversationId, userId: currentUserId, fileId: newMessageId() });
        const { error: upErr } = await withTimeout(
          supabase.storage.from(bucket).upload(path, file, { contentType: check.contentType }),
          UPLOAD_TIMEOUT_MS[check.kind]
        );
        if (upErr) {
          console.error('[messages] 添付のアップロードに失敗:', upErr.message);
          setSendError(`${check.kind === 'video' ? '動画' : '画像'}をアップロードできませんでした。通信状況と形式・大きさ（${CHAT_ATTACH_HINT}）を確認して、もう一度お試しください。`);
          return;
        }
        draft.url = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
      }

      const res = await withTimeout(sendMessage(conversationId, body, draft.url, draft.id), SEND_TIMEOUT_MS);
      if (!res || res.error || !res.message) {
        setSendError(res?.error ?? 'メッセージを送信できませんでした。ページを再読み込みして、もう一度お試しください。');
        return;
      }
      const sent = res.message;
      setMessages((prev) => mergeMessages(prev, [sent]));
      setText('');
      removeAttach();
      draftRef.current = null;
      setNotice(res.warning ?? null);
    } catch (err) {
      console.error('[messages] 送信に失敗:', err);
      setSendError('通信に失敗したため、送信できたか確認できませんでした。もう一度送信してください（同じ内容なら二重には届きません）。');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  const canSend = !sending && (!!text.trim() || !!attachFile);

  const quickReplies = role ? QUICK_REPLIES[role] : [];
  async function askAi() {
    setAiLoading(true); setAiErr(null); setAiCands([]);
    try {
      const r = await suggestReplies(conversationId);
      if (r.candidates?.length) setAiCands(r.candidates);
      else setAiErr(r.error ?? '作れませんでした');
    } catch {
      setAiErr('作れませんでした');
    } finally {
      setAiLoading(false);
    }
  }
  /** 定型文・AIの返信案は入力欄に入れるだけ。送信は本人が送信ボタンを押したときに行う */
  function insertPhrase(phrase: string) {
    if (sendingRef.current) return;
    onTextChange(phrase);
    setTimeout(() => textareaRef.current?.focus(), 0);
  }

  return (
    <div className="flex flex-col sm:h-[65vh]">
      {/* メッセージ一覧 */}
      <div ref={scrollRef} className="relative flex-1 space-y-3 p-4 max-sm:pb-0 sm:overflow-y-auto">
        {loadFailed && (
          <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-sm font-bold text-amber-800">
            これまでのメッセージを読み込めませんでした。ページを再読み込みしてください。
          </p>
        )}
        {messages.length === 0 && !loadFailed && (
          <p className="py-10 text-center text-sm text-slate-400">
            メッセージを送って取引を始めましょう。
          </p>
        )}

        {messages.map((m) => {
          const mine = m.sender_id === currentUserId;
          const view = chatAttachmentView(m.attachment_url, SUPABASE_URL);
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                  mine ? 'bg-navy-500 text-white' : 'bg-white text-slate-800 ring-1 ring-slate-200'
                }`}
              >
                {view === 'video' && (
                  <div className="mb-1.5">
                    <video src={m.attachment_url!} controls playsInline preload="metadata" aria-label="添付動画" className="max-h-60 w-full rounded-xl bg-black" />
                    <a href={m.attachment_url!} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[11px] underline">再生できないときは動画を開く</a>
                  </div>
                )}
                {view === 'file' && (
                  <a href={m.attachment_url!} target="_blank" rel="noopener noreferrer" className="mb-1.5 flex items-center gap-1 underline"><FileText className="h-4 w-4" />添付ファイルを開く</a>
                )}
                {view === 'image' && (
                  <a href={m.attachment_url!} target="_blank" rel="noopener noreferrer" className="block mb-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={m.attachment_url!}
                      alt="添付画像"
                      className="max-h-60 w-auto max-w-full rounded-xl object-contain hover:opacity-90"
                    />
                  </a>
                )}
                {m.body && (
                  <p className="whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>
                )}
                <p className={`mt-1 text-[10px] ${mine ? 'text-navy-200' : 'text-slate-400'}`}>
                  {formatDateTime(m.created_at)}
                </p>
              </div>
            </div>
          );
        })}

        {/* 入力中インジケーター */}
        {otherTyping && (
          <div className="flex justify-start">
            <div className="flex items-center gap-1.5 rounded-2xl bg-white px-4 py-2.5 text-sm text-slate-500 shadow-sm ring-1 ring-slate-200">
              <span className="flex gap-1">
                {[0, 150, 300].map((delay) => (
                  <span
                    key={delay}
                    className="h-2 w-2 rounded-full bg-slate-400 animate-bounce"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </span>
              入力中…
            </div>
          </div>
        )}

        {/* スマホ：画面下に固定した入力欄の分の余白 */}
        <div ref={bottomRef} style={{ '--composer-h': `${composerH}px` } as React.CSSProperties} className="max-sm:h-[var(--composer-h)]" />
      </div>

      {/* 入力まわり。スマホは画面下に固定（この画面では下部メニューを出さない）、PC は枠の下端 */}
      <div
        ref={composerRef}
        data-chat-composer
        className="relative bg-white max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-30 max-sm:pb-[env(safe-area-inset-bottom)] max-sm:shadow-[0_-2px_8px_rgba(0,0,0,0.06)]"
      >

      {/* 新着メッセージボタン */}
      {showNewMsg && (
        <div className="absolute -top-11 left-1/2 -translate-x-1/2 whitespace-nowrap">
          <button
            type="button"
            onClick={() => { scrollToBottom(); setShowNewMsg(false); }}
            className="flex items-center gap-1.5 rounded-full bg-navy-500 px-4 py-2 text-xs font-bold text-white shadow-lg hover:bg-navy-600"
          >
            <ChevronDown className="h-3.5 w-3.5" />
            新着メッセージ
          </button>
        </div>
      )}

      {/* 写真・動画のプレビュー */}
      {attachPreview && (
        <div className="relative flex items-center gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2">
          {attachKind === 'video' ? (
            <video src={attachPreview} muted playsInline controls preload="metadata" aria-label="添付プレビュー" className="h-28 w-48 rounded-lg bg-black" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={attachPreview} alt="添付プレビュー" className="h-16 w-24 rounded-lg object-cover" />
          )}
          <button
            type="button"
            onClick={removeAttach}
            disabled={sending}
            aria-label="添付を取り消す"
            className="shrink-0 rounded-full bg-black/60 p-1 text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <p className="min-w-0 text-xs text-slate-500">
            {sending && attachKind === 'video' ? '動画を送っています。大きい動画は数分かかることがあります。画面を閉じないでください。' : 'この内容で送ります。住所やナンバーなど、見せたくないものが写っていないか確認してください。'}
          </p>
        </div>
      )}

      {/* クイック返信（入力が空のときのみ） */}
      {quickReplies.length > 0 && !text.trim() && !attachFile && (
        <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-slate-50 px-3 py-2">
          {quickReplies.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => insertPhrase(q)}
              className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-600 transition hover:border-teal-300 hover:text-teal-700"
            >
              {q.length > 18 ? `${q.slice(0, 18)}…` : q}
            </button>
          ))}
        </div>
      )}

      {/* AI返信候補：押すと入力欄に入る（送るのは自分で確認してから） */}
      <div className="border-t border-slate-100 bg-white px-3 py-2">
        {aiCands.length > 0 ? (
          <div className="max-h-[35vh] space-y-1.5 overflow-y-auto">
            <p className="flex items-center justify-between text-[11px] font-bold text-slate-400">
              AIの返信案（押すと入力欄に入ります。内容を確認してから送ってください）
              <button type="button" onClick={() => setAiCands([])} className="text-slate-400 hover:text-slate-600">閉じる</button>
            </p>
            {aiCands.map((c, i) => (
              <button
                key={i}
                type="button"
                onClick={() => { insertPhrase(c); setAiCands([]); }}
                className="block w-full rounded-xl border border-teal-200 bg-teal-50/60 px-3 py-2 text-left text-sm text-slate-700 hover:border-teal-400"
              >
                {c}
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={askAi}
            disabled={aiLoading || messages.length === 0}
            className="flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:underline disabled:opacity-40"
          >
            <Sparkles className="h-3.5 w-3.5" />{aiLoading ? 'AIが返信案を考えています…' : 'AIに返信案を出してもらう'}
          </button>
        )}
        {aiErr && <p className="mt-1 text-xs text-amber-700">{aiErr}</p>}
      </div>

      {/* 送信の結果（失敗の理由・伏せ字にしたときの案内） */}
      {sendError && (
        <p role="alert" className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700">{sendError}</p>
      )}
      {notice && (
        <p role="status" className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800">{notice}</p>
      )}

      {/* 入力フォーム */}
      <form
        onSubmit={handleSend}
        className="flex items-end gap-2 border-t border-slate-200 bg-white p-3"
      >
        {/* 写真・動画の添付ボタン */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={sending}
          aria-label="写真・動画を添付"
          className="flex shrink-0 flex-col items-center rounded-xl border border-slate-200 px-2 py-1.5 text-navy-600 hover:bg-slate-50 disabled:opacity-40"
          title={CHAT_ATTACH_HINT}
        >
          <ImagePlus className="h-4 w-4" />
          <span className="text-[10px] font-bold leading-tight">写真・動画</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept={CHAT_ATTACH_ACCEPT}
          className="hidden"
          onChange={onFilePick}
        />

        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSend(e);
          }}
          rows={1}
          readOnly={sending}
          aria-label="メッセージ"
          placeholder="メッセージを入力"
          className="input max-h-32 flex-1 resize-none read-only:bg-slate-50 read-only:text-slate-500"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label={sending ? '送信中' : '送信'}
          title="送信（Ctrl+Enter）"
          className="btn-primary shrink-0 px-4 py-2.5 disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100 disabled:shadow-none"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </form>
      <p className="bg-white px-4 pb-2 text-[11px] text-slate-500">{CHAT_ATTACH_HINT}<span className="hidden sm:inline">　Ctrl+Enter でも送信できます</span></p>
      </div>
    </div>
  );
}
