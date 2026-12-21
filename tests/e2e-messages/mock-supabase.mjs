// Supabase の代わりをする偽サーバー（メッセージ画面の E2E 専用・メモリ上だけ）。
// messages_insert_party（本人かつ当事者だけ送信できる）と、主キーの重複エラーをまねる。
// Realtime（WebSocket）にはわざと応答しない：届かなくても自分の送信が表示されることを確かめるため。
import http from 'node:http';

const BUYER = 'aaaaaaaa-0000-4000-8000-000000000001';
const SELLER = 'aaaaaaaa-0000-4000-8000-000000000002';
const LISTING = 'bbbbbbbb-0000-4000-8000-000000000001';
const CONV = 'cccccccc-0000-4000-8000-000000000001';
const listing = { id: LISTING, title: 'テスト車両 アクア', maker: 'トヨタ', model: 'アクア', price: 500000, status: 'active', seller_id: SELLER, listing_images: [] };

let state;
function reset(messages = []) {
  state = {
    messages,
    insertCalls: 0,
    control: { insertDelay: 0, insertFails: false, uploadFails: false },
    conv: {
      id: CONV, listing_id: LISTING, buyer_id: BUYER, seller_id: SELLER, case_id: null,
      last_message_at: '2020-01-01T00:00:00Z', created_at: '2020-01-01T00:00:00Z',
      buyer_last_read_at: '2020-01-01T00:00:00Z', seller_last_read_at: '2020-01-01T00:00:00Z',
      listings: listing, case: null, buyer: { display_name: '買主' }, seller: { display_name: '売主' },
    },
  };
}
reset();

const readBody = (req) => new Promise((resolve) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => { const s = Buffer.concat(chunks).toString(); try { resolve(JSON.parse(s)); } catch { resolve(null); } });
});

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://mock');
  const send = (status, body) => {
    res.writeHead(status, {
      'content-type': 'application/json', 'content-range': '*/0',
      'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*',
    });
    res.end(req.method === 'HEAD' || status === 204 ? undefined : JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') return send(200, {});
  const body = ['POST', 'PATCH', 'PUT'].includes(req.method) ? await readBody(req) : null;
  // トークンは「利用者ID」そのもの（テストのログイン状態）
  const uid = (req.headers.authorization ?? '').replace('Bearer ', '').split('.')[1] ?? null;
  const single = (req.headers.accept ?? '').includes('vnd.pgrst.object');
  const eq = (k) => url.searchParams.get(k)?.replace(/^eq\./, '');
  const path = url.pathname;

  if (path === '/__reset') { reset(body?.messages); return send(200, {}); }
  if (path === '/__control') { Object.assign(state.control, body); return send(200, {}); }
  if (path === '/__state') return send(200, state);

  if (path === '/auth/v1/user') {
    return uid ? send(200, { id: uid, aud: 'authenticated', email: 'test@example.com', user_metadata: {}, app_metadata: {} }) : send(401, { message: 'no session' });
  }
  if (path.startsWith('/storage/v1/object/')) return state.control.uploadFails ? send(400, { message: 'mime type not supported' }) : send(200, { Key: path });

  if (path === '/rest/v1/conversations') {
    if (req.method === 'PATCH') { Object.assign(state.conv, body); return send(204); }
    const party = uid === BUYER || uid === SELLER;
    const rows = party && (!eq('id') || eq('id') === CONV) ? [state.conv] : [];
    return single ? send(rows[0] ? 200 : 406, rows[0] ?? { code: 'PGRST116', message: '0 rows' }) : send(200, rows);
  }
  // id 指定のときだけ返す（一覧・サイトマップには出さない）
  if (path === '/rest/v1/listings' && eq('id')) return single ? send(200, listing) : send(200, [listing]);
  if (path === '/rest/v1/messages') {
    if (req.method === 'POST') {
      state.insertCalls += 1;
      const c = { ...state.control };
      if (c.insertDelay) await new Promise((r) => setTimeout(r, c.insertDelay));
      if (c.insertFails) return send(500, { code: 'XX000', message: 'mock failure' });
      if (body.sender_id !== uid || (uid !== BUYER && uid !== SELLER)) return send(403, { code: '42501', message: 'new row violates row-level security policy' });
      if (state.messages.some((m) => m.id === body.id)) return send(409, { code: '23505', message: 'duplicate key value' });
      const row = { ...body, created_at: new Date().toISOString() };
      state.messages.push(row);
      return send(201, row);
    }
    const rows = state.messages.filter((m) => !eq('id') || m.id === eq('id'));
    return send(200, rows);
  }
  if (path === '/rest/v1/rpc/mark_conversation_read') {
    if (uid === BUYER) state.conv.buyer_last_read_at = new Date().toISOString();
    if (uid === SELLER) state.conv.seller_last_read_at = new Date().toISOString();
    return send(204);
  }
  if (path.startsWith('/rest/v1/rpc/')) return send(200, path.endsWith('is_blocked_between') ? false : null);
  if (path.startsWith('/rest/v1/')) return single ? send(406, { code: 'PGRST116', message: '0 rows' }) : send(200, []);
  return send(404, {});
}).listen(54399, '127.0.0.1');
