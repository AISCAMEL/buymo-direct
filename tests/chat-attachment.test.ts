import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatAttachmentView, chatStorageTarget, checkChatFile, ownChatAttachmentKind, sniffChatFile, verifyChatAttachment } from '../lib/chat-attachment';

const BASE = 'https://x.supabase.co';
const PUB = `${BASE}/storage/v1/object/public`;
const ids = { conversationId: 'cccccccc-0000-4000-8000-000000000001', userId: 'aaaaaaaa-0000-4000-8000-000000000001' };
const F = '11111111-1111-4111-8111-111111111111';
const MB = 1024 * 1024;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const MP4 = new Uint8Array([0, 0, 0, 0x18, ...Buffer.from('ftypmp42')]);
const EXE = new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0]);

test('送れる形式と上限：写真5MB・動画50MB。境界ちょうどは送れる', () => {
  for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/gif']) assert.ok(checkChatFile({ type, size: 5 * MB }).ok, type);
  assert.ok(!checkChatFile({ type: 'image/png', size: 5 * MB + 1 }).ok);
  for (const type of ['video/mp4', 'video/quicktime', 'video/webm']) assert.ok(checkChatFile({ type, size: 50 * MB }).ok, type);
  assert.ok(!checkChatFile({ type: 'video/mp4', size: 50 * MB + 1 }).ok);
  assert.ok(checkChatFile({ name: 'IMG_1.MOV', type: '', size: 10 }).ok);
});

test('危険な形式・対象外の形式は送れない', () => {
  for (const f of [
    { name: 'a.exe', type: 'application/x-msdownload' }, { name: 'a.apk', type: 'application/vnd.android.package-archive' },
    { name: 'a.zip', type: 'application/zip' }, { name: 'a.html', type: 'text/html' }, { name: 'a.svg', type: 'image/svg+xml' },
    { name: 'a.pdf', type: 'application/pdf' }, { name: 'a.exe', type: '' }, { name: 'a.mp4.exe', type: '' }, { name: 'a.heic', type: 'image/heic' },
  ]) assert.ok(!checkChatFile({ ...f, size: 100 }).ok, f.name);
});

test('中身の判定：名前だけ変えた実行ファイルは写真・動画と見なさない', () => {
  assert.equal(sniffChatFile(PNG), 'image');
  assert.equal(sniffChatFile(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])), 'image');
  assert.equal(sniffChatFile(new Uint8Array(Buffer.from('RIFF0000WEBPVP8 '))), 'image');
  assert.equal(sniffChatFile(MP4), 'video');
  assert.equal(sniffChatFile(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0])), 'video');
  assert.equal(sniffChatFile(EXE), null);
  assert.equal(sniffChatFile(new Uint8Array(Buffer.from('<html><script>'))), null);
  assert.equal(sniffChatFile(new Uint8Array(0)), null);
});

test('保存できる添付は、この会話の写真と、本人がこの会話に送った動画だけ', () => {
  for (const [kind, ext] of [['image', 'jpg'], ['video', 'mov']] as const) {
    const t = chatStorageTarget(kind, ext, { ...ids, fileId: F });
    assert.equal(ownChatAttachmentKind(`${PUB}/${t.bucket}/${t.path}`, ids, BASE), kind);
  }
  for (const url of [
    'https://evil.example/a.png', 'javascript:alert(1)', `https://evil.example/${PUB}/chat-images/${ids.conversationId}/${F}.png`,
    `${PUB}/chat-images/other/${F}.png`, `${PUB}/chat-images/${ids.conversationId}/../other/${F}.png`, `${PUB}/chat-images/${ids.conversationId}/${F}.exe`,
    `${PUB}/listing-images/other/chat/${ids.conversationId}/${F}.mp4`, `${PUB}/kyc-documents/${ids.conversationId}/${F}.png`,
  ]) assert.equal(ownChatAttachmentKind(url, ids, BASE), null, url);
});

test('表示：外部のURLは出さない。以前のHEICはファイルとして開ける', () => {
  assert.equal(chatAttachmentView(`${PUB}/chat-images/c/${F}.jpeg`, BASE), 'image');
  assert.equal(chatAttachmentView(`${PUB}/chat-images/c/${F}.heic`, BASE), 'file');
  assert.equal(chatAttachmentView(`${PUB}/listing-images/u/chat/c/${F}.mp4`, BASE), 'video');
  assert.equal(chatAttachmentView('javascript:alert(1)', BASE), null);
  assert.equal(chatAttachmentView('https://evil.example/a.png', BASE), null);
  assert.equal(chatAttachmentView(null, BASE), null);
});

test('サーバー側の確認：保存された中身が合わなければ送らない。確認できないときも送らない', async () => {
  const url = `${PUB}/chat-images/${ids.conversationId}/${F}.png`;
  const from = (b: Uint8Array, status = 206) => (async () => new Response(b as BodyInit, { status })) as typeof fetch;
  assert.deepEqual(await verifyChatAttachment(url, ids, BASE, from(PNG)), { ok: true, kind: 'image' });
  assert.ok(!(await verifyChatAttachment(url, ids, BASE, from(EXE))).ok);
  assert.ok(!(await verifyChatAttachment(url, ids, BASE, from(MP4))).ok);
  assert.ok(!(await verifyChatAttachment(url, ids, BASE, from(PNG, 404))).ok);
  let called = false;
  assert.ok(!(await verifyChatAttachment('http://169.254.169.254/', ids, BASE, (async () => { called = true; return new Response(''); }) as typeof fetch)).ok);
  assert.equal(called, false, '外部のURLには接続しない');
});
