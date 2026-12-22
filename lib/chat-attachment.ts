// 取引チャットの写真・動画の添付：形式・容量・保存先の決まり（画面・サーバー・説明ページで共通）。
//
// 写真：chat-images バケット（5MB・supabase/migrations/20240003_chat_images.sql）の <会話ID>/<番号>.<拡張子>
// 動画：出品動画と同じ listing-images バケット（50MB・lib/listing-video.ts）の <本人ID>/chat/<会話ID>/<番号>.<拡張子>
//       （バケットの RLS で、本人のフォルダにしか書けない）
// 名前や種類だけを変えた実行ファイルなどを通さないよう、ファイルの先頭の中身も確かめる（選んだとき・送るときの両方）。
import { VIDEO_BUCKET, VIDEO_FORMATS_LABEL, VIDEO_MAX_MB, checkVideoFile, formatMb } from '@/lib/listing-video';

export const CHAT_IMAGE_BUCKET = 'chat-images';
export const CHAT_IMAGE_MAX_MB = 5;
export const CHAT_VIDEO_MAX_MB = VIDEO_MAX_MB;
export const CHAT_IMAGE_FORMATS_LABEL = 'JPEG・PNG・WebP・GIF';
export const CHAT_VIDEO_FORMATS_LABEL = VIDEO_FORMATS_LABEL;
export const CHAT_ATTACH_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,.jpg,.jpeg,.png,.webp,.gif,.mp4,.mov,.webm,.m4v';
/** 画面に出す案内（チャットの入力欄・/escrow で同じ文言を使う） */
export const CHAT_ATTACH_HINT = `写真（${CHAT_IMAGE_FORMATS_LABEL}・${CHAT_IMAGE_MAX_MB}MBまで）／動画（${CHAT_VIDEO_FORMATS_LABEL}・${CHAT_VIDEO_MAX_MB}MBまで）`;

export type ChatAttachmentKind = 'image' | 'video';

const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const IMAGE_FILE = new RegExp(`^${UUID}\\.(jpe?g|png|webp|gif)$`, 'i');
const VIDEO_FILE = new RegExp(`^${UUID}\\.(mp4|mov|webm|m4v)$`, 'i');

export type ChatAttachmentCheck =
  | { ok: true; kind: ChatAttachmentKind; ext: string; contentType: string }
  | { ok: false; error: string };

/** 種類・大きさ・ファイル名の判定（送る前にブラウザで行う）。 */
export function checkChatFile(file: { name?: string; type?: string; size: number }): ChatAttachmentCheck {
  const type = (file.type ?? '').toLowerCase();
  if (type.startsWith('image/')) {
    const ext = IMAGE_TYPES[type];
    if (!ext) return { ok: false, error: `この形式の写真は送れません。${CHAT_IMAGE_FORMATS_LABEL} の写真を選んでください。` };
    if (!(file.size > 0)) return { ok: false, error: '写真のファイルが空です。もう一度選び直してください。' };
    if (file.size > CHAT_IMAGE_MAX_MB * 1024 * 1024) {
      return { ok: false, error: `写真は${CHAT_IMAGE_MAX_MB}MBまで送れます（選んだ写真：${formatMb(file.size)}）。小さい写真を選んでください。` };
    }
    return { ok: true, kind: 'image', ext, contentType: type };
  }
  const named = /\.(mp4|mov|webm|m4v)$/i.test(file.name ?? '');
  if (type.startsWith('video/') || ((!type || type === 'application/octet-stream') && named)) {
    const v = checkVideoFile(file);
    return v.ok ? { ok: true, kind: 'video', ext: v.ext, contentType: v.contentType } : v;
  }
  return { ok: false, error: `送れるのは写真（${CHAT_IMAGE_FORMATS_LABEL}）と動画（${CHAT_VIDEO_FORMATS_LABEL}）だけです。` };
}

/** 先頭の数バイトから中身の種類を判定する。写真・動画でなければ null。 */
export function sniffChatFile(head: Uint8Array): ChatAttachmentKind | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...head.slice(from, to));
  if (head.length < 8) return null;
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image';
  if (head[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image';
  if (ascii(0, 4) === 'GIF8') return 'image';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image';
  // MP4・MOV（古い MOV は ftyp がなく moov などで始まる）
  if (['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(ascii(4, 8))) return 'video';
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'video'; // WebM
  return null;
}

export const SNIFF_ERROR = 'ファイルの中身が写真・動画ではないため、送れません。別のファイルを選んでください。';

export function chatStorageTarget(kind: ChatAttachmentKind, ext: string, ids: { conversationId: string; userId: string; fileId: string }): { bucket: string; path: string } {
  return kind === 'image'
    ? { bucket: CHAT_IMAGE_BUCKET, path: `${ids.conversationId}/${ids.fileId}.${ext}` }
    : { bucket: VIDEO_BUCKET, path: `${ids.userId}/chat/${ids.conversationId}/${ids.fileId}.${ext}` };
}

function storagePath(url: string, supabaseUrl: string | undefined, bucket: string): string | null {
  if (!supabaseUrl) return null;
  const prefix = `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${bucket}/`;
  return url.startsWith(prefix) ? url.slice(prefix.length) : null;
}

/** 保存できる添付か：BUYMOの保存先にある、この会話の写真か、本人がこの会話に送った動画だけ。 */
export function ownChatAttachmentKind(url: string, ids: { conversationId: string; userId: string }, supabaseUrl: string | undefined): ChatAttachmentKind | null {
  const img = storagePath(url, supabaseUrl, CHAT_IMAGE_BUCKET);
  if (img?.startsWith(`${ids.conversationId}/`) && IMAGE_FILE.test(img.slice(ids.conversationId.length + 1))) return 'image';
  const vid = storagePath(url, supabaseUrl, VIDEO_BUCKET);
  const dir = `${ids.userId}/chat/${ids.conversationId}/`;
  if (vid?.startsWith(dir) && VIDEO_FILE.test(vid.slice(dir.length))) return 'video';
  return null;
}

/** 表示のしかた。BUYMOの保存先にないURLは null（リンクも出さない）。以前の形式の写真（HEICなど）は file。 */
export function chatAttachmentView(url: string | null | undefined, supabaseUrl: string | undefined): 'image' | 'video' | 'file' | null {
  if (!url) return null;
  const img = storagePath(url, supabaseUrl, CHAT_IMAGE_BUCKET);
  if (img) return /\.(jpe?g|png|webp|gif)$/i.test(img) ? 'image' : 'file';
  const vid = storagePath(url, supabaseUrl, VIDEO_BUCKET);
  return vid && /^[^/]+\/chat\/[^/]+\/[^/]+\.(mp4|mov|webm|m4v)$/i.test(vid) ? 'video' : null;
}

/** 送信時のサーバー側の確認：保存先と、実際に保存されたファイルの中身。問題なければ種類を返す。 */
export async function verifyChatAttachment(
  url: string,
  ids: { conversationId: string; userId: string },
  supabaseUrl: string | undefined,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true; kind: ChatAttachmentKind } | { ok: false; error: string }> {
  const kind = ownChatAttachmentKind(url, ids, supabaseUrl);
  if (!kind) return { ok: false, error: 'この添付は送れません。写真か動画を選び直してください。' };
  try {
    const res = await fetcher(url, { headers: { Range: 'bytes=0-63' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!res.ok || !res.body) throw new Error(`status ${res.status}`);
    const reader = res.body.getReader();
    let head = new Uint8Array(0);
    while (head.length < 12) {
      const { done, value } = await reader.read();
      if (done) break;
      const next = new Uint8Array(head.length + value.length);
      next.set(head);
      next.set(value, head.length);
      head = next;
    }
    await reader.cancel().catch(() => {});
    return sniffChatFile(head) === kind ? { ok: true, kind } : { ok: false, error: SNIFF_ERROR };
  } catch (e) {
    console.error('[messages] 添付の確認に失敗:', e instanceof Error ? e.message : e);
    return { ok: false, error: '添付を確認できませんでした。もう一度送信してください。' };
  }
}
