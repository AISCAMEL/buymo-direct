'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { GitCompare, X } from 'lucide-react';
import { getCompareIds, removeFromCompare, clearCompare } from '@/lib/compare-store';

// 比較バーを表示するページ（車両カードが並ぶ一覧系のみ）。
const COMPARE_PATHS = ['/listings', '/genre', '/area', '/dashboard/favorites'];
// 査定ページは比較バーを出さない（入力用の固定ボタンと重ならないように）
const NO_COMPARE_PATHS = ['/listings/valuation'];

export function CompareBar() {
  const router = useRouter();
  const pathname = usePathname() || '';
  const [ids, setIds] = useState<string[]>([]);
  const barRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => {
    setIds(getCompareIds());
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener('compare-updated', refresh);
    return () => window.removeEventListener('compare-updated', refresh);
  }, [refresh]);

  function handleRemoveSlot(id: string) {
    removeFromCompare(id);
    setIds(getCompareIds());
    window.dispatchEvent(new Event('compare-updated'));
  }

  function handleClear() {
    clearCompare();
    setIds([]);
    window.dispatchEvent(new Event('compare-updated'));
  }

  // 一覧系ページ以外、または0台のときは完全に非表示（モバイルでのチラ見えも解消）
  const onComparePage = COMPARE_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))
    && !NO_COMPARE_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));
  const visible = onComparePage && ids.length > 0;

  // 比較バーの高さを --compare-bar-h に入れる（本文の下の余白・サポートチャットのボタンが、その分だけ上に逃げる）
  useEffect(() => {
    const root = document.documentElement;
    const el = barRef.current;
    if (!visible || !el) { root.style.setProperty('--compare-bar-h', '0px'); return; }
    const set = () => root.style.setProperty('--compare-bar-h', `${el.getBoundingClientRect().height}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.setProperty('--compare-bar-h', '0px'); };
  }, [visible]);

  if (!visible) return null;

  return (
    // スマホ：下部メニューのすぐ上（高さは --bottom-nav-h。電話・LINEのバーの有無で変わる）
    <div ref={barRef} data-compare-bar className="fixed bottom-[var(--bottom-nav-h,6.5rem)] left-0 right-0 z-40 bg-navy-500 text-white shadow-lg sm:bottom-0">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2">
        <GitCompare className="h-5 w-5 shrink-0 text-navy-200" />

        {/* Slots */}
        <div className="flex flex-1 gap-2 overflow-x-auto">
          {[0, 1, 2].map((i) => {
            const id = ids[i];
            return (
              <div
                key={i}
                className={[
                  'flex min-w-[80px] items-center justify-center rounded border px-2 py-1 text-xs',
                  id
                    ? 'border-navy-200 bg-navy-400 text-white'
                    : 'border-dashed border-navy-200/50 text-navy-200',
                ].join(' ')}
              >
                {id ? (
                  <span className="flex items-center gap-1">
                    <span className="max-w-[60px] truncate font-bold">車両{i + 1}</span>
                    <button
                      onClick={() => handleRemoveSlot(id)}
                      aria-label="削除"
                      className="shrink-0 opacity-70 hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ) : (
                  <span>＋ 追加</span>
                )}
              </div>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={handleClear}
            className="rounded px-2 py-1 text-xs text-navy-200 hover:bg-navy-400"
          >
            クリア
          </button>
          <button
            onClick={() => router.push('/compare')}
            disabled={ids.length < 2}
            className="rounded bg-accent-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-accent-600 disabled:opacity-40"
          >
            比較する
          </button>
        </div>
      </div>
    </div>
  );
}
