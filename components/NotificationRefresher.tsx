'use client';

import { useCallback, useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

// ヘッダー・下部メニューの未読バッジ（レイアウトのサーバー描画）を、実際の未読に合わせて描き直す。
//   - 新着：messages の INSERT（Realtime の配信対象。RLS で自分の会話の分だけ届く）で描き直す
//   - 既読：スレッドを開いたとき（画面遷移ではレイアウトが描き直されないため）、既読にしてから描き直す
//   - 開いているスレッドに届いた新着は、見えているときだけ既読にしてから描き直す（バッジに残さない）
//   - 別のタブ・端末で読んだ分は、画面に戻ったときに描き直す
const THREAD_PATH = /^\/messages\/([^/]+)$/;
const REFRESH_GAP_MS = 1500;
const VISIBLE_GAP_MS = 10_000;

function openThreadId(pathname: string): string | null {
  return pathname.match(THREAD_PATH)?.[1] ?? null;
}

export function NotificationRefresher({ userId }: { userId: string }) {
  const router = useRouter();
  const pathname = usePathname() || '';
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  // 連続した更新は間引く（最後の1回は必ず反映する）
  const lastRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refresh = useCallback(() => {
    const wait = lastRef.current + REFRESH_GAP_MS - Date.now();
    if (wait <= 0) {
      lastRef.current = Date.now();
      router.refresh();
      return;
    }
    if (timerRef.current) return;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      lastRef.current = Date.now();
      router.refresh();
    }, wait);
  }, [router]);

  // 開いているスレッドを既読にしてから描き直す
  const markOpenThreadRead = useCallback(async () => {
    const id = openThreadId(pathRef.current);
    if (!id || document.visibilityState !== 'visible') return;
    try {
      await createClient().rpc('mark_conversation_read', { p_conversation_id: id });
    } catch { /* 既読化に失敗しても描き直しは続ける */ }
  }, []);

  // スレッドを開いたとき（画面遷移・直接アクセスとも）
  useEffect(() => {
    if (!openThreadId(pathname)) return;
    let alive = true;
    void markOpenThreadRead().then(() => { if (alive) refresh(); });
    return () => { alive = false; };
  }, [pathname, markOpenThreadRead, refresh]);

  // 別のタブ・端末で読んだ／届いた分：画面に戻ったときに描き直す（頻度は抑える）
  useEffect(() => {
    let lastVisible = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastVisible < VISIBLE_GAP_MS) return;
      lastVisible = Date.now();
      void markOpenThreadRead().then(refresh);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [markOpenThreadRead, refresh]);

  // 会話の更新（Realtime で届く環境のみ）。既読時刻だけの更新では描き直さない
  //（スレッドの描画で既読にする → 更新が届く → 描き直す、のくり返しを防ぐ）
  const seenRef = useRef(new Map<string, string>());
  const onConversationUpdate = useCallback((payload: { new?: unknown }) => {
    const c = (payload.new ?? {}) as { id?: string; last_message_at?: string };
    if (c.id && c.last_message_at) {
      if (seenRef.current.get(c.id) === c.last_message_at) return;
      seenRef.current.set(c.id, c.last_message_at);
      if (c.id === openThreadId(pathRef.current)) { void markOpenThreadRead().then(refresh); return; }
    }
    refresh();
  }, [markOpenThreadRead, refresh]);

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`notif-header:${userId}`)
      // 新着メッセージ（自分の送信は、送信の処理で既読になり描き直される）
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
      }, (payload) => {
        const msg = payload.new as { conversation_id?: string; sender_id?: string };
        if (!msg || msg.sender_id === userId) return;
        if (msg.conversation_id && msg.conversation_id === openThreadId(pathRef.current)) {
          void markOpenThreadRead().then(refresh);
        } else {
          refresh();
        }
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'conversations',
        filter: `buyer_id=eq.${userId}`,
      }, onConversationUpdate)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'conversations',
        filter: `seller_id=eq.${userId}`,
      }, onConversationUpdate)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'escrow_transactions',
        filter: `buyer_id=eq.${userId}`,
      }, refresh)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'escrow_transactions',
        filter: `seller_id=eq.${userId}`,
      }, refresh)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    };
  }, [userId, refresh, markOpenThreadRead, onConversationUpdate]);

  return null;
}
