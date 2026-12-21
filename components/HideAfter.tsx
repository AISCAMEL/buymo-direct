'use client';

import { useEffect, useState, type ReactNode } from 'react';

// setTimeout に渡せる最大の待ち時間（約24.8日）。これより先の期限はタイマーを張らない（読み込み時の判定で足りる）。
const MAX_TIMEOUT_MS = 2_147_483_647;

/**
 * 期限（エポックミリ秒）を過ぎたら中身を消す。
 * サーバー側の判定が本体で、これはキャッシュ済みのページ（ISR）が期限をまたいで配られたときの保険。
 */
export function HideAfter({ until, children }: { until: number; children: ReactNode }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const left = until - Date.now();
    if (left <= 0) {
      setVisible(false);
      return;
    }
    if (left > MAX_TIMEOUT_MS) return;
    const id = setTimeout(() => setVisible(false), left);
    return () => clearTimeout(id);
  }, [until]);
  return visible ? <>{children}</> : null;
}
