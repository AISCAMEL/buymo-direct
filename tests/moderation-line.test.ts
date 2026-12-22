import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeMessage, maskContacts, maskPartText } from '../lib/moderation';

test('LINE への誘導は検知して伏せる', () => {
  for (const s of [
    'LINE交換しませんか', 'LINE ID教えてください', 'LINE ID: taro123', 'LINEID taro123', 'ラインで連絡ください', 'LINEで送ってください',
    'LINEアカウントはtaro_1です', 'line: taro123', 'LINE@buymo', 'ライン交換お願いします', '私のLINE追加してください', 'LINEのIDはtaro123',
  ]) {
    const r = analyzeMessage(s);
    assert.ok(r.reasons.includes('LINEの誘導'), s);
    assert.ok(r.masked.includes('保護しました'), s);
    assert.ok(!/taro/.test(r.masked), `ID が残っている: ${r.masked}`);
  }
});

test('車の言葉の「ライン」は伏せない', () => {
  for (const s of [
    'スカイライン GT-R', 'スカイライン 交換歴なし', 'オンライン相談OK', 'オンラインで連絡できます', 'AMG Line', 'メルセデス C200 AMGライン 追加装備あり',
    'AMG Line 追加オプション', 'アウディ A4 S-Line', 'S line 登録済み', 'Mライン', 'ラインナップ追加', 'ボディラインがきれい', 'LINEAR', 'ブレーキライン交換', 'online ID',
  ]) {
    assert.equal(maskContacts(s), s);
    assert.ok(!analyzeMessage(s).reasons.includes('LINEの誘導'), s);
  }
});

test('部品の純正品番は残し、電話番号は伏せる', () => {
  const s = '純正 04465-12345 と 08152-12345-A0 のセット';
  assert.equal(maskPartText(s), s);
  assert.ok(!maskPartText('連絡は 090-1234-5678 まで').includes('1234'));
  assert.ok(!maskPartText('電話 0246-12-3456').includes('3456'));
});

test('メールの件名：本文用に無害化した文字を元に戻す', async () => {
  const { plainSubject } = await import('../lib/email');
  assert.equal(plainSubject('【BUYMO】A&amp;B &lt;新車&gt; &#39;18'), "【BUYMO】A&B <新車> '18");
});
