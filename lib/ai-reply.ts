// AI返信候補の出力（JSON配列のはず）を安全に取り出す。崩れていても行ごとに拾う。
export function parseReplyCandidates(raw: string, max = 3): string[] {
  const text = (raw ?? '').trim();
  const clean = (arr: unknown[]) =>
    arr
      .filter((x): x is string => typeof x === 'string')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.length <= 300)
      .slice(0, max);
  const m = text.match(/\[[\s\S]*\]/);
  if (m) {
    try {
      const arr = JSON.parse(m[0]);
      if (Array.isArray(arr)) {
        const r = clean(arr);
        if (r.length) return r;
      }
    } catch {
      /* 行ごとに拾う */
    }
  }
  return clean(
    text
      .split('\n')
      .map((l) => l.replace(/^\s*(?:[-*・]|\d+[.)．、])\s*/, '').replace(/^["「]|["」],?$/g, '').trim())
      .filter((l) => l && !/^[\[\]]$/.test(l)),
  );
}
