// 査定写真アップロード（/api/appraisal/upload）の判定ロジック。
// ルートから切り出してテストできるようにしている。

/**
 * 同一オリジンからのリクエストか（外部からの悪用を抑止）。
 *
 * 以前は NEXT_PUBLIC_SITE_URL のホストと比較していたが、本番の環境変数は
 * buymo-direct.vercel.app を指しており、buymo.me から送るお客様の写真が
 * 全て 403「不正なリクエストです」になっていた（2026-12-18 実機で確認）。
 * 環境変数に依存せず、実際にリクエストを受けたホストと比べる。
 * あわせて自社ドメイン（buymo.me とそのサブドメイン）からの送信も許可する。
 */
export function isSameOriginRequest(req: Request): boolean {
  try {
    const origin = req.headers.get('origin') ?? req.headers.get('referer') ?? '';
    if (!origin) return true; // Origin を送らない環境（ネイティブWebView等）は許容
    const originHost = new URL(origin).hostname.toLowerCase();
    const forwarded = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const requestHost = (forwarded || new URL(req.url).host).split(':')[0].toLowerCase();
    if (originHost === requestHost) return true;
    return originHost === 'buymo.me' || originHost.endsWith('.buymo.me');
  } catch {
    return false;
  }
}

const EXT_CONTENT_TYPE: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

/**
 * 保存時の Content-Type を決める。
 * iPhone の HEIC はブラウザによって file.type が空になることがあるため、
 * その場合は拡張子から補う。画像と判定できないものは null。
 */
export function imageContentType(fileType: string, ext: string): string | null {
  if (fileType.startsWith('image/')) return fileType;
  if (!fileType) return EXT_CONTENT_TYPE[ext] ?? null;
  return null;
}
