import { NextResponse } from 'next/server';
import { isAdminUser } from '@/lib/admin';
import { escapeHtml as h } from '@/lib/ops-alert';
import { jst, loadContract, loadForViewer } from '@/lib/contracts/service';
import { STATUS_LABEL, TEMPLATES } from '@/lib/contracts/templates';

export const dynamic = 'force-dynamic';

/** 印刷用の契約書（ブラウザの「印刷」からPDFで保存できる）。当事者と本部だけ。 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await loadForViewer(id).catch(() => null);
  const b = v?.bundle ?? ((await isAdminUser()) ? await loadContract(id).catch(() => null) : null);
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' };
  if (!b) return new NextResponse('<!doctype html><meta charset="utf-8"><p>契約書を開けません。ご案内のメールのリンクから開くか、ログインしてください。</p>', { status: 404, headers });
  const { contract: c, parties, consents, verify } = b;
  const role = (r: string) => TEMPLATES[c.type].roles.find((x) => x.role === r)?.label ?? r;
  const rows = parties.map((p) => {
    const s = consents.find((x) => x.party_id === p.id);
    return `<tr><th>${h(role(p.role))}</th><td>${s ? `${h(s.typed_name)}<br>${h(jst(s.agreed_at))} 同意` : 'まだ同意していません'}<br>本人確認：${p.identity_ok_at ? `済み（${h(jst(p.identity_ok_at))}）` : 'まだ済んでいません'}</td></tr>`;
  }).join('') + (TEMPLATES[c.type].operatorIsParty ? `<tr><th>BUYMO（合同会社アイズ）</th><td>${c.completed_at ? `${h(jst(c.completed_at))} 承諾` : 'まだ承諾していません'}</td></tr>` : '');
  const mark = c.status === 'cancelled' ? '取消済み' : c.status === 'completed' ? '' : '契約はまだ完了していません';
  return new NextResponse(`<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${h(c.title)} ${h(c.contract_no)}</title><style>
body{font-family:"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif;color:#111;max-width:720px;margin:24px auto;padding:0 16px;line-height:1.8;font-size:14px}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:0}.mark{border:2px solid #b91c1c;color:#b91c1c;padding:4px 12px;font-weight:bold;display:inline-block}
table{width:100%;border-collapse:collapse;margin-top:12px;break-inside:avoid}th,td{border:1px solid #999;padding:6px 10px;text-align:left;vertical-align:top;font-weight:normal}th{width:32%;background:#f3f4f6}
.code{font-family:monospace;font-size:11px;word-break:break-all}button{font:inherit;padding:10px 20px;margin-bottom:16px}@media print{button{display:none}body{margin:0;max-width:none}}@page{size:A4;margin:18mm}
</style></head><body><button onclick="window.print()">印刷する・PDFで保存する</button>
${mark ? `<p class="mark">${h(mark)}</p>` : ''}<pre>${h(c.body)}</pre>
<table><tr><th>契約番号</th><td>${h(c.contract_no)}</td></tr><tr><th>状態</th><td>${h(STATUS_LABEL[c.status])}</td></tr>${rows}<tr><th>文面の版</th><td>${h(c.template_version)}</td></tr><tr><th>改ざん検知コード（SHA-256）</th><td class="code">${h(c.body_sha256)}</td></tr><tr><th>改ざんの確認</th><td>${verify.ok ? '保存したときの内容と一致しています' : h(verify.problems.join('／'))}（${h(jst(new Date().toISOString()))} 時点）</td></tr></table>
</body></html>`, { headers });
}
