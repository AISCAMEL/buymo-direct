// 通信や端末内の保存が応答しないまま待ち続けないための、時間切れつきの待ち合わせ。

export class TimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TimeoutError';
  }
}

/** run の完了を ms まで待つ。間に合わなければ signal を中断し、message を理由に失敗させる。 */
export async function withTimeout<T>(run: (signal: AbortSignal) => PromiseLike<T>, ms: number, message: string): Promise<T> {
  const ac = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(run(ac.signal)),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new TimeoutError(message)); // 中断のエラーより先に、分かる理由で失敗させる
          ac.abort();
        }, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** 出品のIDを画面側で決めるための UUID（保存し直しても同じ出品になり、二重に作られない）。 */
export function newUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
