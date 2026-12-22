import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { priceHeading, taxNote, taxShortNote } from '../lib/consumption-tax';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('消費税の表示：販売店は税込、個人どうしは対象外。税込と対象外を同時に書かない', () => {
  const dealer = { dealer_id: 'd' }, user = {}, proxy = { listing_type: 'proxy' };
  assert.equal(priceHeading(dealer), '車両価格（税込）');
  assert.equal(priceHeading(user), '車両価格');
  assert.match(taxShortNote(dealer)!, /販売店が定める消費税/);
  assert.match(taxShortNote(user)!, /対象外/);
  assert.equal(taxShortNote(proxy), null);
  assert.match(taxNote(dealer, 'taxable')!, /販売店が定める消費税がかかります/);
  assert.doesNotMatch(taxNote(dealer, 'exempt')!, /消費税がかかります/);
});

test('/escrow：重要な注意事項は7つ。追加した案内がすべて入っている', () => {
  const guide = read('components/escrow/EscrowGuideSections.tsx');
  const block = guide.slice(guide.indexOf('}[] = [', guide.indexOf('IMPORTANT_NOTICES')), guide.indexOf('export function ImportantNotices'));
  assert.equal(block.match(/\{ title: /g)?.length, 7);
  const page = read('app/escrow/page.tsx');
  for (const c of ['ImportantNotices', 'EscrowFlowChart', 'DirectDealFlow', 'ChatAndVisitGuide', 'ConsumptionTaxGuide']) assert.ok(page.includes(`<${c} />`), c);
});

test('フッター：掲載店募集は残し、FC加盟店募集とFC無料オンライン説明会は出さない', () => {
  const footer = read('components/Footer.tsx');
  assert.ok(footer.includes('掲載店募集'));
  assert.ok(!footer.includes('FC加盟店募集'));
  assert.ok(!footer.includes('FC無料オンライン説明会'));
});
