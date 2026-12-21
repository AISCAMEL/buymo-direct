// 申込状況の照会（/status のフォーム）の結果を、ボタンの近くに出す一言にする。
// サーバーの部品を読み込まない（ブラウザ側のフォームからも使う）。

export type LookupNotice = { kind: 'ok' | 'none' | 'error'; text: string };

/** /api/status の応答（または通信失敗）から、利用者向けの一言を作る */
export function lookupNotice(res: { ok: boolean; cases?: unknown[]; error?: string } | null): LookupNotice {
  if (!res) return { kind: 'error', text: '通信に失敗しました。時間をおいてもう一度お試しください。' };
  if (!res.ok) return { kind: 'error', text: res.error || '確認できませんでした' };
  const n = res.cases?.length ?? 0;
  if (!n) return { kind: 'none', text: 'お申し込みは見つかりませんでした。' };
  return { kind: 'ok', text: `確認できました（${n}件）。下の「照会結果」に表示しています。` };
}

/** 照会結果へのスクロール。視差効果を減らす設定の端末では、アニメーションせずに移動する */
export function scrollBehavior(): ScrollBehavior {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  } catch {
    return 'auto';
  }
}
