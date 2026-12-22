// 掲載店・加盟店の申込（dealer_leads）から、加盟店（dealers）に引き継ぐ項目を取り出す。副作用なし。
// 会社名・店舗名・エリアは専用列が無く、申込時に message の先頭へ「見出し: 内容」で保存している（app/join/actions.ts）。
import { PREFECTURES } from '@/lib/constants';

export type LeadDealerSource = {
  name?: string | null;
  phone?: string | null;
  message?: string | null;
  business_type_wish?: string | null;
  records?: unknown;
};

export type LeadDealerFields = {
  name: string;
  company_name: string | null;
  phone: string | null;
  prefecture: string | null;
  service_area: string | null;
  business_type: 'corporation' | 'sole_proprietor';
};

/** message の先頭（---より前）から、会社名・店舗名・エリアを読む。申込者の自由記入は読まない。 */
export function parseLeadMessage(message: string | null | undefined): { company: string; storeName: string; area: string } {
  const head = String(message ?? '').split('\n---\n')[0];
  if (!head.startsWith('申込区分:')) return { company: '', storeName: '', area: '' };
  const get = (label: string) => head.split('\n').find((l) => l.startsWith(`${label}:`))?.slice(label.length + 1).trim() ?? '';
  return { company: get('会社名・屋号'), storeName: get('店舗名'), area: get('エリア') };
}

/** エリアの文から都道府県を決める。はっきり書かれているときだけ（市区町村からの推測はしない）。 */
export function prefectureFromArea(area: string | null | undefined): string | null {
  const s = String(area ?? '').trim();
  const hits = PREFECTURES.filter((p) => s.includes(p)).sort((a, b) => s.indexOf(a) - s.indexOf(b));
  if (hits.length) return hits[0];
  return PREFECTURES.find((p) => p.replace(/[都府県]$/, '') === s) ?? null;
}

/** 加盟店の項目。店名は 店舗名 → 会社名・屋号 → 氏名 の順。エリアは審査で確定した内容を優先する。 */
export function dealerFieldsFromLead(l: LeadDealerSource): LeadDealerFields {
  const m = parseLeadMessage(l.message);
  const reviewed = String((l.records as { review?: { area?: string } } | null | undefined)?.review?.area ?? '').trim();
  return {
    name: m.storeName || m.company || l.name?.trim() || '（店舗名未設定）',
    company_name: m.company || null,
    phone: l.phone ?? null,
    prefecture: prefectureFromArea(reviewed) ?? prefectureFromArea(m.area),
    service_area: reviewed || m.area || null,
    business_type: l.business_type_wish === 'sole_proprietor' ? 'sole_proprietor' : 'corporation',
  };
}
