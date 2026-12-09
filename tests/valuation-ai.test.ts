import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  shouldCorrect, buybackFromMarket, blendMarket, parseMarketJson, haishaOfferFromMarket, coerceValuationAiSettings,
  DEFAULT_VALUATION_AI_SETTINGS as D, type MarketEstimate,
} from '../lib/valuation-ai';

const base = { maker: 'トヨタ', model: 'アクア', tableRetail: 1_500_000, compsCount: 0, compsMedian: 0 };

test('補正の条件：価格表で十分な車はかけない／輸入車・自由入力・ズレやすい車種・ズレが大きい車はかける', () => {
  assert.equal(shouldCorrect(base, D).on, false);
  assert.equal(shouldCorrect({ ...base, model: undefined }, D).on, false);
  assert.equal(shouldCorrect({ ...base, maker: '輸入車', model: '3シリーズ' }, D).on, true);
  assert.equal(shouldCorrect({ ...base, model: 'スカイライン', modelCustom: true }, D).on, true);
  assert.equal(shouldCorrect({ ...base, maker: 'その他', model: 'エルフ' }, D).on, true);
  assert.match(shouldCorrect({ ...base, model: 'ランドクルーザープラド' }, D).reason, /ズレやすい/);
  assert.equal(shouldCorrect({ ...base, compsCount: 5, compsMedian: 2_200_000 }, D).on, true); // 47%のズレ
  assert.equal(shouldCorrect({ ...base, compsCount: 5, compsMedian: 1_600_000 }, D).on, false);
  assert.equal(shouldCorrect({ ...base, maker: '輸入車', model: 'X3' }, { ...D, enabled: false }).on, false);
  assert.equal(shouldCorrect(base, { ...D, alwaysCorrect: true }).on, true);
});

test('表示額＝相場の推定×係数−諸費用（既定の係数0.83・諸費用0なら今までと同じ）', () => {
  const b = buybackFromMarket(2_000_000, D);
  assert.equal(b.est, 1_660_000);
  assert.equal(b.lower, 1_530_000);
  assert.equal(b.upper, 1_790_000);
  const c = buybackFromMarket(2_000_000, { coefficient: 0.75, fixedCost: 50_000, spreadPct: 5 });
  assert.equal(c.est, 1_450_000);
  assert.ok(c.lower < c.est && c.est < c.upper);
});

const m = (over: Partial<MarketEstimate>): MarketEstimate => ({ retailLow: 0, retailHigh: 0, retailMid: 3_000_000, buyLow: null, buyHigh: null, samples: 5, confidence: 'high', note: '', sources: [], ...over });

test('相場の合わせ方：確からしさで重み付け・極端な値は価格表の倍率の範囲に収める', () => {
  assert.equal(blendMarket(2_000_000, m({}), D), Math.round(3_000_000 * 0.85 + 2_000_000 * 0.15));
  assert.equal(blendMarket(2_000_000, m({ confidence: 'low' }), D), Math.round(3_000_000 * 0.4 + 2_000_000 * 0.6));
  // 価格表の2.5倍を超える値は2.5倍で止める
  assert.equal(blendMarket(1_000_000, m({ retailMid: 9_000_000 }), D), Math.round(2_500_000 * 0.85 + 1_000_000 * 0.15));
});

test('Claude の返答（JSON）の読み取りと検証', () => {
  const p = parseMarketJson('調べました。\n{"retail_low": 2500000, "retail_high": 3100000, "retail_median": 2800000, "buy_low": null, "buy_high": null, "sample_count": 6, "confidence": "high", "note": "カーセンサー等の掲載6件"}');
  assert.equal(p?.retailMid, 2_800_000);
  assert.equal(p?.confidence, 'high');
  assert.equal(parseMarketJson('{"retail_low": 0, "retail_high": 0}'), null);
  assert.equal(parseMarketJson('相場は分かりませんでした'), null);
  assert.equal(parseMarketJson('{"retail_low": 300, "retail_high": 200}'), null);
});

test('廃車：価格表より下げない・上乗せは上限まで', () => {
  const h = D.haisha;
  assert.equal(haishaOfferFromMarket(30_000, m({ retailMid: 20_000 }), h), 30_000);
  const up = haishaOfferFromMarket(30_000, m({ retailMid: 400_000 }), h);
  assert.equal(up, 30_000 + Math.floor((400_000 * 0.7 - 20_000 - 30_000) / 1000) * 1000);
  assert.equal(haishaOfferFromMarket(30_000, m({ retailMid: 5_000_000 }), h), 30_000 + h.maxUplift);
});

test('設定の読み込み：範囲外の値は丸め、壊れた値は既定に戻す', () => {
  const s = coerceValuationAiSettings({ coefficient: 5, fixedCost: -1, timeoutMs: 999999, volatileModels: ['  ジムニー ', ''], haisha: { coefficient: 'x' } });
  assert.equal(s.coefficient, 1.2);
  assert.equal(s.fixedCost, 0);
  assert.equal(s.timeoutMs, 25000);
  assert.deepEqual(s.volatileModels, ['ジムニー']);
  assert.equal(s.haisha.coefficient, D.haisha.coefficient);
  assert.deepEqual(coerceValuationAiSettings(null), D);
});

// ── 偽の Claude API サーバーで、補正・時間切れ・失敗の動きを確かめる ──
test('相場の調査：間に合えば反映／時間切れは裏で続ける／失敗は価格表に戻す', async () => {
  let mode: 'ok' | 'slow' | 'fail' = 'ok';
  const reply = {
    id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10 },
    content: [
      { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'ハリアー 中古 2020' } },
      { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: [{ type: 'web_search_result', url: 'https://example.com/harrier', title: 'ハリアー 中古車', encrypted_content: 'x', page_age: null }] },
      { type: 'text', text: '{"retail_low": 2800000, "retail_high": 3400000, "retail_median": 3100000, "buy_low": null, "buy_high": null, "sample_count": 5, "confidence": "high", "note": "掲載5件"}' },
    ],
  };
  const server = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      const send = () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(reply)); };
      if (mode === 'fail') { res.writeHead(500, { 'content-type': 'application/json' }); res.end('{"type":"error","error":{"type":"api_error","message":"boom"}}'); return; }
      if (mode === 'slow') setTimeout(send, 600); else send();
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  process.env.ANTHROPIC_API_KEY = 'test-key';
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const { lookupKaitoriMarket } = await import('../lib/valuation-ai');
  const input = { maker: 'トヨタ', model: 'ハリアー', year: 2020, mileageKm: 50000, condition: 'good', compsCount: 0, compsMedian: 0, tableRetail: 2_500_000 };
  const s = { ...D, cacheDays: 0 };
  try {
    const ok = await lookupKaitoriMarket(input, s, 3000);
    assert.equal(ok.status, 'hit');
    if (ok.status === 'hit') {
      assert.equal(ok.estimate.retailMid, 3_100_000);
      assert.deepEqual(ok.estimate.sources, ['https://example.com/harrier']);
    }
    mode = 'slow';
    const slow = await lookupKaitoriMarket(input, s, 100);
    assert.equal(slow.status, 'pending');
    if (slow.status === 'pending') assert.equal((await slow.background as MarketEstimate).retailMid, 3_100_000);
    mode = 'fail';
    const fail = await lookupKaitoriMarket(input, s, 3000);
    assert.equal(fail.status, 'error');
  } finally {
    server.close();
  }
});
