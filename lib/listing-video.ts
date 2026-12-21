// 出品動画（スマホで撮った動画のアップロード）の検証と保存先（副作用なし）。
//
// 保存先は出品写真と同じ公開バケット listing-images の「本人のフォルダ/videos/」。
// バケットの RLS（schema.sql）で、ログイン中の本人のフォルダ（先頭が auth.uid()）にしか書けない。
// サイズの上限は Supabase Storage の1ファイル上限（Free プランは 50MB。config.toml と同じ）に合わせる。
// 動画の URL は既存の listings.video_url 列にそのまま入れる（YouTube の URL と同じ列。新しい列は作らない）。

export const VIDEO_BUCKET = 'listing-images';
export const VIDEO_MAX_MB = 50;
export const VIDEO_MAX_BYTES = VIDEO_MAX_MB * 1024 * 1024;

/** 受け付ける形式（MIME → 保存する拡張子）。詳細ページは拡張子で直再生（video要素）を判定する。 */
export const VIDEO_TYPES: Record<string, 'mp4' | 'mov' | 'webm' | 'm4v'> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'video/x-m4v': 'm4v',
};
const EXT_TO_TYPE: Record<string, string> = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4v: 'video/x-m4v' };

/** input[type=file] の accept。スマホでは撮影・写真ライブラリ・ファイルから選べる（capture は付けない）。 */
export const VIDEO_ACCEPT = 'video/*,.mp4,.mov,.webm,.m4v';
export const VIDEO_FORMATS_LABEL = 'MP4・MOV（iPhone）・WebM';

export type VideoCheck =
  | { ok: true; ext: 'mp4' | 'mov' | 'webm' | 'm4v'; contentType: string }
  | { ok: false; error: string };

export function formatMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10}MB`;
}

/** 動画ファイルの形式とサイズを確かめる（送る前にブラウザで判定）。 */
export function checkVideoFile(file: { name?: string; type?: string; size: number }): VideoCheck {
  const type = (file.type ?? '').toLowerCase();
  const nameExt = (file.name ?? '').toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
  let ext = VIDEO_TYPES[type];
  // 端末によっては種類が空・汎用（application/octet-stream）で渡ってくるので、そのときだけ拡張子で判定
  if (!ext && (!type || type === 'application/octet-stream') && nameExt in EXT_TO_TYPE) {
    ext = VIDEO_TYPES[EXT_TO_TYPE[nameExt]];
  }
  if (!ext) {
    if (type.startsWith('image/')) return { ok: false, error: '写真ではなく動画ファイルを選んでください（写真は上の「車両写真」から追加できます）。' };
    return { ok: false, error: `この形式の動画には対応していません。${VIDEO_FORMATS_LABEL} の動画を選んでください。` };
  }
  if (!(file.size > 0)) return { ok: false, error: '動画ファイルが空です。もう一度選び直してください。' };
  if (file.size > VIDEO_MAX_BYTES) {
    return {
      ok: false,
      error: `動画が大きすぎます（${formatMb(file.size)}）。${VIDEO_MAX_MB}MBまでです。短く撮り直すか、画質を下げて撮影してください（目安：1080pで約30秒まで）。`,
    };
  }
  return { ok: true, ext, contentType: EXT_TO_TYPE[ext] };
}

/** 保存先のパス（バケット内）。先頭は必ず本人の userId（RLS の条件）。 */
export function videoStoragePath(userId: string, ext: string, now: number = Date.now(), rand: string = Math.random().toString(36).slice(2, 10)): string {
  return `${userId}/videos/${now}-${rand}.${ext}`;
}

const PUBLIC_MARKER = `/storage/v1/object/public/${VIDEO_BUCKET}/`;

/** アップロードした動画（listing-images の …/videos/…）の URL なら、バケット内のパスを返す。 */
export function uploadedVideoPath(url: string | null | undefined): string | null {
  if (!url) return null;
  const i = url.indexOf(PUBLIC_MARKER);
  if (i < 0) return null;
  const path = url.slice(i + PUBLIC_MARKER.length).split('?')[0];
  return /^[0-9a-f-]{36}\/videos\/[\w.-]+\.(mp4|mov|webm|m4v)$/i.test(path) ? path : null;
}

/** その人が自分でアップロードした動画のパス（消してよいのは本人のものだけ）。 */
export function ownVideoPath(url: string | null | undefined, userId: string): string | null {
  const p = uploadedVideoPath(url);
  return p && p.startsWith(`${userId}/videos/`) ? p : null;
}

/** 保存する video_url：アップロードした動画があればそれを優先、なければ入力された URL。 */
export function resolveVideoUrl(uploaded: string | null | undefined, typed: string | null | undefined): string | null {
  const u = (uploaded ?? '').trim();
  if (u) return u;
  const t = (typed ?? '').trim();
  return t || null;
}

/** アップロード失敗時のエラー文（Storage の応答から）。 */
export function uploadErrorMessage(status: number, body: string): string {
  const b = body.toLowerCase();
  if (status === 413 || b.includes('maximum allowed size') || b.includes('payload too large')) {
    return `動画が大きすぎてアップロードできませんでした。${VIDEO_MAX_MB}MBより小さい動画にしてください。`;
  }
  if (status === 415 || b.includes('mime type')) return `この形式の動画は保存できません。${VIDEO_FORMATS_LABEL} の動画を選んでください。`;
  if (status === 401 || status === 403) return 'ログインの有効期限が切れた可能性があります。ページを再読み込みして、もう一度お試しください。';
  if (status === 0) return '通信が途切れたため、アップロードできませんでした。電波の良い場所（Wi-Fi など）でもう一度お試しください。';
  return `アップロードに失敗しました（${status}）。時間をおいてもう一度お試しください。`;
}
