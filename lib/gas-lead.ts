// 申込を、今の BUYMO 案件ボード（Google Apps Script）にも届ける。
// buymo.me を BUYMO ダイレクトに切り替えたあとも、本部はこれまでどおり案件ボードで受け付けられるようにするため。
// お客様へのメールはこのサイト側で送るので、メールアドレスは email 欄に入れず本文に書く（二重送信を防ぐ）。
export const DEFAULT_GAS_LEAD_URL =
  'https://script.google.com/macros/s/AKfycbxO8sl8moAF6lFwliBm-0JQAdJcv17TAcw_gq2KOt-2fPkLqsh1wP3CZE2NJKT62lVBsw/exec';

export async function forwardLeadToGas(lead: {
  source: string;
  genre?: string;
  name: string;
  phone?: string;
  email?: string;
  car: string;
  lines?: (string | null | undefined)[];
}): Promise<void> {
  const url = process.env.GAS_LEAD_URL ?? DEFAULT_GAS_LEAD_URL;
  if (!url || url === 'off') return;
  const body = [
    lead.phone ? `電話：${lead.phone}` : null,
    lead.email ? `メール：${lead.email}` : null,
    ...(lead.lines ?? []),
    `— ${lead.source}（BUYMO ダイレクト）`,
  ]
    .filter(Boolean)
    .join('\n');
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        type: 'buymo_lead',
        source: lead.source,
        genre: lead.genre ?? '',
        name: lead.name,
        email: '',
        car: lead.car,
        message: body,
        photos: [],
      }),
      redirect: 'follow',
      signal: ctrl.signal,
    }).finally(() => clearTimeout(timer));
  } catch (err) {
    console.error('[gas-lead] 案件ボードへの送信に失敗:', err instanceof Error ? err.message : err);
  }
}
