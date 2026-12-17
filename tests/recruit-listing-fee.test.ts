import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRecruitGenre, RECRUIT_GENRES } from '../lib/recruit-genres';

// 販売店・買取店（掲載店）の料金は「問い合わせごとの成果課金」（2026-12-17決定）。単価・金額は載せない。
test('販売店・買取店の募集：成果課金の説明で、成約手数料・金額を出さない', () => {
  const g = getRecruitGenre('appraisal')!;
  const text = JSON.stringify({ feeLines: g.feeLines, feeBenefit: g.feeBenefit, flow: g.flow, faqs: g.faqs, earn: g.earn });
  assert.match(text, /問い合わせごとの成果課金/);
  assert.match(text, /審査の際に/);
  assert.doesNotMatch(text, /成約(した)?(とき|時)の手数料|成約時のみ/);
  assert.doesNotMatch(text, /[0-9０-９][0-9０-９,]*\s*(円|%|％)/);
  assert.doesNotMatch(text, /本部/);
});

test('他のジャンル（プロの作業受注）は従来どおり（料金説明の上書きなし）', () => {
  for (const g of RECRUIT_GENRES.filter((x) => x.key !== 'appraisal')) {
    assert.equal(g.feeLines, undefined, g.key);
  }
});
