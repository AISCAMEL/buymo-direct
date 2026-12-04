// テスト・デモで作ったアカウントを見分ける（本部の「テスト・デモの掃除」画面用）。
// 本物のお客様を消さないよう、はっきりテストと分かるものだけを候補にする。

export const DEMO_DOMAIN = '@buymo-demo.jp';

/** テスト・デモのアカウントらしいか（メールか表示名で判定） */
export function testReason(email: string | null | undefined, name?: string | null): string | null {
  const e = (email ?? '').toLowerCase();
  const n = name ?? '';
  if (e.endsWith(DEMO_DOMAIN)) return 'デモ用アカウント';
  if (/\+(test|buyer|seller|demo|dealer|pro)[^@]*@/.test(e)) return 'テスト用の別名アドレス（+test など）';
  if (/(^|[._-])(test|demo)([._+-]|\d|@)/.test(e)) return 'メールに test / demo';
  if (/(テスト|デモ|てすと)/.test(n)) return '名前に テスト / デモ';
  return null;
}

/** 削除の確認文字が正しいか */
export function confirmOk(input: string | null | undefined): boolean {
  return (input ?? '').trim() === '削除する';
}
