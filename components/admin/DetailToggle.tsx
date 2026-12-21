'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

/**
 * 一覧カードの「詳細を開く／閉じる」。最初は閉じている。
 * 閉じても中身は画面から隠すだけで消さないので、入力途中の内容は開閉や再描画をしても残る。
 * name は読み上げ用（どの案件の詳細か）。
 */
export function DetailToggle({ name, children }: { name: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const top = useRef<HTMLButtonElement>(null);
  const cls = 'flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-xl border border-navy-200 bg-white px-4 text-sm font-bold text-navy-700 hover:bg-navy-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-500';
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <div className="mt-3">
      <button ref={top} type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className={`${cls} scroll-mt-24`}>
        {open ? '詳細を閉じる' : '詳細を開く'}<span className="sr-only">（{name}）</span>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </button>
      <div id={id} role="group" aria-label={`${name}の詳細`} hidden={!open}>
        {children}
        {/* 長い詳細を読み終えた場所からも閉じられるように。閉じたら元のボタンへ戻す */}
        <button
          type="button" aria-expanded={open} aria-controls={id} className={`${cls} mt-4`}
          onClick={() => {
            setOpen(false);
            requestAnimationFrame(() => { top.current?.focus({ preventScroll: true }); top.current?.scrollIntoView({ block: 'center' }); });
          }}
        >
          詳細を閉じる<span className="sr-only">（{name}）</span>
          <ChevronUp className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
