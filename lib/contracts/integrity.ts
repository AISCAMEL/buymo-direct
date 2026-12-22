// 電子契約の改ざん検知：本文のハッシュと、記録の連鎖（1件前の記録のハッシュを次の記録に含める）。
import { createHash, randomBytes } from 'node:crypto';

export const sha256 = (s: string): string => createHash('sha256').update(s, 'utf8').digest('hex');

/** 改行・末尾の空白をそろえた本文。ハッシュは必ずこの形で計算する。 */
export function normalizeBody(s: string): string {
  return s.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').trim() + '\n';
}

/** キーの順番に左右されない JSON（DB から読み直しても同じ文字列になる）。 */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

export type ChainEvent = { contract_id: string; n: number; type: string; actor: string; detail: Record<string, unknown>; at: string; prev_sha256: string | null; sha256: string };

/** at は DB から戻ると表記が変わるため、必ず ISO（ミリ秒）にそろえる。 */
export function eventHash(e: Omit<ChainEvent, 'sha256'>): string {
  return sha256(canonicalJson([e.contract_id, e.n, e.type, e.actor, e.detail, new Date(e.at).toISOString(), e.prev_sha256]));
}

export type ConsentLike = { party_id: string; body_sha256: string; typed_name: string; agreed_at: string };

export type VerifyResult = { ok: boolean; problems: string[] };

/** 本文・同意・記録の連鎖がすべて食い違わないかを確かめる。 */
export function verifyContract(c: { id: string; status?: string; body: string; body_sha256: string }, consents: ConsentLike[], events: ChainEvent[]): VerifyResult {
  const problems: string[] = [];
  if (sha256(c.body) !== c.body_sha256) problems.push('契約書の本文が、保存したときの内容と違います');
  for (const s of consents) {
    if (s.body_sha256 !== c.body_sha256) problems.push(`${s.typed_name} さんが同意した本文と、今の本文が違います`);
    const ev = events.find((e) => e.type === 'agreed' && e.detail.party_id === s.party_id);
    if (!ev) problems.push(`${s.typed_name} さんの同意の記録がそろっていません`);
    else if (ev.detail.typed_name !== s.typed_name || ev.detail.body_sha256 !== s.body_sha256 || new Date(String(ev.detail.agreed_at)).getTime() !== new Date(s.agreed_at).getTime()) problems.push(`${s.typed_name} さんの同意の記録が書き換えられています`);
  }
  let prev: string | null = null;
  [...events].sort((a, b) => a.n - b.n).forEach((e, i) => {
    if (e.n !== i + 1 || e.prev_sha256 !== prev || eventHash(e) !== e.sha256) problems.push(`記録 ${e.n} 番が、保存したときの内容と違います`);
    prev = e.sha256;
  });
  if (!events.length) problems.push('契約の記録がありません');
  if (c.status && c.status !== 'draft') {
    const sent = events.find((e) => e.type === 'sent');
    if (!sent || sent.detail.body_sha256 !== c.body_sha256) problems.push('送付したときの本文と、今の本文が違います');
  }
  return { ok: problems.length === 0, problems };
}

/** 契約書を開くための鍵（メールのリンク用）。DB には sha256 だけを保存する。 */
export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: sha256(token) };
}
