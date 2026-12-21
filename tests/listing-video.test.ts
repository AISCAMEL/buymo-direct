import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  VIDEO_MAX_BYTES,
  checkVideoFile,
  videoStoragePath,
  uploadedVideoPath,
  ownVideoPath,
  resolveVideoUrl,
  uploadErrorMessage,
} from '../lib/listing-video';
import { toVideoEmbed } from '../lib/video';

const UID = '11111111-2222-3333-4444-555555555555';
const OTHER = '99999999-2222-3333-4444-555555555555';
const BASE = 'https://abc.supabase.co/storage/v1/object/public/listing-images/';

test('MP4・MOV・WebM・M4V を受け付け、拡張子と種類を決める', () => {
  assert.deepEqual(checkVideoFile({ name: 'a.mp4', type: 'video/mp4', size: 1000 }), { ok: true, ext: 'mp4', contentType: 'video/mp4' });
  assert.deepEqual(checkVideoFile({ name: 'IMG_0001.MOV', type: 'video/quicktime', size: 1000 }), { ok: true, ext: 'mov', contentType: 'video/quicktime' });
  assert.equal(checkVideoFile({ name: 'a.webm', type: 'video/webm', size: 1 }).ok, true);
  assert.equal(checkVideoFile({ name: 'a.m4v', type: 'video/x-m4v', size: 1 }).ok, true);
});

test('種類が空・汎用のときだけ拡張子で判定する', () => {
  assert.deepEqual(checkVideoFile({ name: 'clip.MOV', type: '', size: 10 }), { ok: true, ext: 'mov', contentType: 'video/quicktime' });
  assert.equal(checkVideoFile({ name: 'clip.mp4', type: 'application/octet-stream', size: 10 }).ok, true);
  // 種類が別物なら拡張子を偽っても通さない
  assert.equal(checkVideoFile({ name: 'evil.mp4', type: 'text/html', size: 10 }).ok, false);
  assert.equal(checkVideoFile({ name: 'evil.exe', type: '', size: 10 }).ok, false);
});

test('写真・その他の形式・空ファイル・上限超過は送る前に止める', () => {
  const img = checkVideoFile({ name: 'a.jpg', type: 'image/jpeg', size: 10 });
  assert.equal(img.ok, false);
  assert.match((img as { error: string }).error, /写真ではなく/);
  assert.equal(checkVideoFile({ name: 'a.avi', type: 'video/x-msvideo', size: 10 }).ok, false);
  assert.equal(checkVideoFile({ name: 'a.mp4', type: 'video/mp4', size: 0 }).ok, false);
  assert.equal(checkVideoFile({ name: 'a.mp4', type: 'video/mp4', size: VIDEO_MAX_BYTES }).ok, true);
  const big = checkVideoFile({ name: 'a.mp4', type: 'video/mp4', size: VIDEO_MAX_BYTES + 1 });
  assert.equal(big.ok, false);
  assert.match((big as { error: string }).error, /50MBまで/);
});

test('保存先は本人のフォルダ/videos/', () => {
  assert.equal(videoStoragePath(UID, 'mp4', 123, 'abc'), `${UID}/videos/123-abc.mp4`);
});

test('アップロード動画のURLからパスを取り出し、本人のものだけ消せる', () => {
  const url = `${BASE}${UID}/videos/123-abc.mov`;
  assert.equal(uploadedVideoPath(url), `${UID}/videos/123-abc.mov`);
  assert.equal(ownVideoPath(url, UID), `${UID}/videos/123-abc.mov`);
  assert.equal(ownVideoPath(url, OTHER), null);
  // 写真・YouTube・パスの細工は対象外
  assert.equal(uploadedVideoPath(`${BASE}${UID}/abc/1.jpg`), null);
  assert.equal(uploadedVideoPath('https://youtu.be/dQw4w9WgXcQ'), null);
  assert.equal(uploadedVideoPath(`${BASE}${UID}/videos/../x.mp4`), null);
  assert.equal(uploadedVideoPath(null), null);
});

test('アップロード動画があればURLより優先する', () => {
  assert.equal(resolveVideoUrl(`${BASE}${UID}/videos/1-a.mp4`, 'https://youtu.be/x'), `${BASE}${UID}/videos/1-a.mp4`);
  assert.equal(resolveVideoUrl('', ' https://youtu.be/x '), 'https://youtu.be/x');
  assert.equal(resolveVideoUrl(null, ''), null);
});

test('アップロード動画のURLは詳細ページで直再生（video要素）になる', () => {
  for (const ext of ['mp4', 'mov', 'webm', 'm4v']) {
    assert.equal(toVideoEmbed(`${BASE}${UID}/videos/1-a.${ext}`)?.kind, 'file');
  }
});

test('アップロード失敗の理由を分かる言葉にする', () => {
  assert.match(uploadErrorMessage(413, ''), /大きすぎ/);
  assert.match(uploadErrorMessage(400, '{"message":"The object exceeded the maximum allowed size"}'), /大きすぎ/);
  assert.match(uploadErrorMessage(0, ''), /通信/);
  assert.match(uploadErrorMessage(403, ''), /ログイン/);
  assert.match(uploadErrorMessage(500, ''), /500/);
});
