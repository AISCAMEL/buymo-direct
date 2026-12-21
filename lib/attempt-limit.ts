// 続けて間違えた回数を数えて、しばらく止める（サーバーのメモリ内。サーバーが入れ替わると数え直しになる簡易なもの）。
export function createAttemptLimiter(o: { max: number; windowMs: number; now?: () => number }) {
  const now = o.now ?? Date.now;
  const map = new Map<string, { n: number; until: number }>();
  const get = (k: string) => {
    const v = map.get(k);
    if (v && v.until <= now()) { map.delete(k); return undefined; }
    return v;
  };
  return {
    blocked: (k: string) => (get(k)?.n ?? 0) >= o.max,
    fail(k: string) {
      if (map.size > 5000) for (const [x, v] of map) if (v.until <= now()) map.delete(x);
      if (map.size > 5000) map.delete(map.keys().next().value as string);
      const v = get(k);
      map.set(k, { n: (v?.n ?? 0) + 1, until: v?.until ?? now() + o.windowMs });
    },
    reset: (k: string) => { map.delete(k); },
  };
}
