/** ログイン後の戻り先をサイト内のパスに限る（外部URL・//host・/\host は拒否）。画面側でも使える。 */
export function safeRedirectPath(raw: string | null | undefined, fallback: string): string {
  const v = (raw ?? '').trim();
  return /^\/(?![/\\])/.test(v) && !/[\u0000-\u001f]/.test(v) ? v : fallback;
}
