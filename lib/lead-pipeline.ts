// 加盟店・掲載店申込（dealer_leads）の段取り：段階・次にやること・記録・ステップメールの止め方。
// 副作用なし（DB・送信はしない）。サーバーアクション（app/admin/leads/actions.ts）と画面が使う。
//
// 段階：①新規受付 → ②資料送付 → ③オンライン相談の日程調整 → ④面談実施 → ⑤審査・条件確認 → ⑥契約 → ⑦加盟店として発行 → ⑧研修・開始
// 段階の外：見送り（lost）・連絡つかず（unreachable）。止めた段階を side_prev_stage に残し、「再開」で戻す。
// 既存の status（new|contacted|converted|closed）は段階から自動で決める（statusFor）。
//
// ステップメール（lib/lead-campaign.ts・/api/lead-campaign）の扱い（安全側）：
// - ②以降へ進んだら止める。以後、①に戻しても再開させない（campaign_stop = 'advanced'）。
// - 連絡つかず・見送りにしたら止める。
// - 再開できるのは、①にいて止まっているもののうち、連絡つかずから①へ戻したもの・①で手動停止したものだけ（canResumeCampaign）。
// - 自動では再開しない（担当がボタンを押したときだけ）。

export const PIPELINE_STAGES = [
  { key: 'new', no: 1, label: '新規受付', short: '受付' },
  { key: 'docs', no: 2, label: '資料送付', short: '資料' },
  { key: 'schedule', no: 3, label: 'オンライン相談の日程調整', short: '日程' },
  { key: 'meeting', no: 4, label: '面談実施', short: '面談' },
  { key: 'review', no: 5, label: '審査・条件確認', short: '審査' },
  { key: 'contract', no: 6, label: '契約', short: '契約' },
  { key: 'issue', no: 7, label: '加盟店として発行', short: '発行' },
  { key: 'training', no: 8, label: '研修・開始', short: '研修' },
] as const;

export type StageKey = (typeof PIPELINE_STAGES)[number]['key'];
export type SideState = 'lost' | 'unreachable';
export const SIDE_LABEL: Record<SideState, string> = { lost: '見送り', unreachable: '連絡つかず' };
export const STAGE_KEYS = PIPELINE_STAGES.map((s) => s.key) as StageKey[];
export const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];

export const VIA_OPTIONS = ['メール', 'LINE', '電話で口頭', '郵送'] as const;
export const METHOD_OPTIONS = ['Google Meet', 'Zoom', '電話', '来社'] as const;
export const TEMP_OPTIONS = ['高い', 'ふつう', '低い'] as const;
export const LOST_REASONS = ['条件が合わない', '時期が合わない', '資金の都合', '他社に決めた', '連絡がつかないまま', 'その他'] as const;
export const REVIEW_CHECKS = [
  '本人確認書類（法人は登記簿・印鑑証明）',
  '古物商許可（未取得なら取得予定を確認）',
  '活動エリアの確定',
  '条件（費用・契約内容）の合意',
] as const;
export const REVIEW_REQUIRED = ['活動エリアの確定', '条件（費用・契約内容）の合意'];
/** 書類の確認。チェックするか、未確認の理由を残さないと契約へ進めない。field は理由の入力欄の名前。 */
export const REVIEW_DOCS = [
  { check: REVIEW_CHECKS[0], label: '本人確認書類', field: 'reason_identity' },
  { check: REVIEW_CHECKS[1], label: '古物商許可', field: 'reason_license' },
] as const;

export type CampaignStopReason = 'advanced' | 'unreachable' | 'lost' | 'manual';

export type LeadRecords = {
  migrated?: boolean;
  docs?: { at: string; via: string; what: string };
  cand?: { at: string; via: string; list: string[] };
  fix?: { at: string; method: string; url?: string; set_at: string };
  remind?: { at: string };
  memo?: { at: string; text: string; temp: string };
  review?: { at: string; area?: string; checks: string[]; unchecked?: { label: string; reason: string }[] };
  contract?: { sent_at?: string; service?: string; signed_at?: string };
  issue?: { at: string; dealer_id?: string | null };
  training?: { date?: string; start?: string };
  side?: { reason: string; at: string };
  campaign_stop?: CampaignStopReason;
  log?: { at: string; t: string; by?: string | null }[];
};

export type PipelineLead = {
  id: string;
  status: string;
  stage: StageKey;
  stage_at: string;
  side_state: SideState | null;
  side_prev_stage: StageKey | null;
  side_at: string | null;
  contact_tries: number;
  records: LeadRecords;
  campaign_status: string | null;
  offers_sent: number | null;
  created_at: string;
  user_id: string | null;
  business_type_wish: string | null;
  source: string | null;
};

/** 段取り（8段階）で扱う申込か。掲載店・FC加盟店・加盟店希望（個人/法人）。プロ（スキル提供）・相談は従来どおり。 */
const PIPELINE_WISHES = new Set(['dealer_franchise', 'dealer_listing', 'sole_proprietor', 'corporation']);
const PIPELINE_SOURCES = new Set(['for-shops', 'fc', 'fc-seminar', 'fc-lp', 'recruit', 'seminar']);
export function isPipelineLead(wish: string | null | undefined, source: string | null | undefined): boolean {
  if (wish === 'pro') return false;
  return PIPELINE_WISHES.has(wish ?? '') || PIPELINE_SOURCES.has(source ?? '');
}

export type Track = 'franchise' | 'listing' | 'dealer';
export function trackOf(wish: string | null | undefined, source: string | null | undefined): Track {
  if (wish === 'dealer_listing' || source === 'for-shops') return 'listing';
  if (wish === 'dealer_franchise' || ['fc', 'fc-seminar', 'fc-lp'].includes(source ?? '')) return 'franchise';
  return 'dealer';
}

export function stageIndex(k: string | null | undefined): number {
  return STAGE_KEYS.indexOf(k as StageKey);
}
export function stageMeta(k: StageKey) {
  return PIPELINE_STAGES[Math.max(0, stageIndex(k))];
}
export function stageTitle(k: StageKey): string {
  const m = stageMeta(k);
  return `${CIRCLED[m.no - 1]} ${m.label}`;
}

/** 段階から既存の status を決める（互換）。⑦は発行前なので contacted、⑧（発行済み）で converted。 */
export function statusFor(stage: StageKey, side: SideState | null): 'new' | 'contacted' | 'converted' | 'closed' {
  if (side === 'lost') return 'closed';
  if (side === 'unreachable') return 'contacted';
  if (stage === 'new') return 'new';
  if (stage === 'training') return 'converted';
  return 'contacted';
}

/** 古い行（段階の列がまだ無い・空）を、status から段階に読み替える。 */
export function normalizeLead(row: Record<string, unknown>): PipelineLead {
  const status = String(row.status ?? 'new');
  const rawStage = row.stage as string | undefined;
  const stage: StageKey = stageIndex(rawStage) >= 0
    ? (rawStage as StageKey)
    : status === 'converted' ? 'training' : status === 'contacted' ? 'docs' : 'new';
  let side = (row.side_state as SideState | null | undefined) ?? null;
  if (side !== 'lost' && side !== 'unreachable') side = rawStage === undefined && status === 'closed' ? 'lost' : null;
  let records = (row.records && typeof row.records === 'object' ? row.records : {}) as LeadRecords;
  // 列の追加後に、古い画面（status だけを変える）で動かされた行の読み替え。
  // 新しい画面では「①で段階の外に出ていない」なら status は必ず new なので、ずれていれば古い画面の操作。
  let st = stage;
  if (rawStage !== undefined && st === 'new' && !side && status !== 'new') {
    if (status === 'converted') st = 'training';
    else if (status === 'contacted') { st = 'docs'; records = { ...records, migrated: true }; }
    else if (status === 'closed') side = 'lost';
  }
  return {
    id: String(row.id),
    status,
    stage: st,
    stage_at: String(row.stage_at ?? row.updated_at ?? row.created_at ?? new Date().toISOString()),
    side_state: side,
    side_prev_stage: stageIndex(row.side_prev_stage as string) >= 0 ? (row.side_prev_stage as StageKey) : side ? 'new' : null,
    side_at: (row.side_at as string | null) ?? (side ? String(row.updated_at ?? row.created_at) : null),
    contact_tries: Number(row.contact_tries ?? 0) || 0,
    records,
    campaign_status: (row.campaign_status as string | null) ?? null,
    offers_sent: (row.offers_sent as number | null) ?? 0,
    created_at: String(row.created_at),
    user_id: (row.user_id as string | null) ?? null,
    business_type_wish: (row.business_type_wish as string | null) ?? null,
    source: (row.source as string | null) ?? null,
  };
}

// ── 日時 ─────────────────────────────────────────
const DAY = 86_400_000;

/** <input type="datetime-local"> の値（例 2027-01-10T19:00）を日本時間として ISO にする。不正なら null。 */
export function parseJstLocal(v: string | null | undefined): string | null {
  const s = String(v ?? '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/);
  if (!m) return null;
  const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+09:00`);
  if (!Number.isFinite(t)) return null;
  const y = Number(m[1]);
  if (y < 2020 || y > 2100) return null;
  return new Date(t).toISOString();
}
/** ISO を datetime-local（日本時間）の値に。 */
export function toJstLocal(iso: string | number | Date): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return d.toISOString().slice(0, 16);
}
export function fmtJst(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tokyo' });
}
export function fmtJstLong(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('ja-JP', { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Tokyo' });
}
export function fmtJstDay(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('ja-JP', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'Asia/Tokyo' });
}
export function daysSince(iso: string | null | undefined, now = Date.now()): number {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / DAY)) : 0;
}

// ── 滞留 ─────────────────────────────────────────
/** この段階に何日いたら「そろそろ」「急ぎ」にするか */
export const STALE_DAYS: Record<StageKey | 'unreachable', [number, number]> = {
  new: [1, 2], docs: [3, 5], schedule: [3, 5], meeting: [2, 4], review: [5, 10], contract: [5, 10], issue: [2, 4], training: [14, 30], unreachable: [3, 7],
};
export type Stay = { days: number; level: 'ok' | 'mid' | 'bad'; text: string };
export function stayOf(l: PipelineLead, now = Date.now()): Stay {
  if (l.side_state === 'lost') { const d = daysSince(l.side_at, now); return { days: d, level: 'ok', text: `見送りから ${d}日` }; }
  const since = l.side_state ? l.side_at : l.stage_at;
  const d = daysSince(since, now);
  if (!l.side_state && l.stage === 'schedule' && l.records.fix?.at && Date.parse(l.records.fix.at) > now) {
    const left = Math.ceil((Date.parse(l.records.fix.at) - now) / DAY);
    return { days: d, level: 'ok', text: `面談まであと ${left}日（この段階に ${d}日）` };
  }
  if (!l.side_state && l.stage === 'training' && l.records.training?.start) return { days: d, level: 'ok', text: '開始済み' };
  const th = STALE_DAYS[l.side_state === 'unreachable' ? 'unreachable' : l.stage];
  const level = d >= th[1] ? 'bad' : d >= th[0] ? 'mid' : 'ok';
  return { days: d, level, text: `この段階に ${d}日${level === 'bad' ? '（急ぎ）' : level === 'mid' ? '（そろそろ）' : ''}` };
}
export function needsAction(l: PipelineLead, now = Date.now()): boolean {
  return l.side_state !== 'lost' && stayOf(l, now).level !== 'ok';
}

// ── 次にやること ────────────────────────────────────
export type FormKind =
  | 'docs' | 'cand' | 'fix' | 'memo' | 'review' | 'contract_sent' | 'contract_signed' | 'training_date' | 'start' | 'lost' | 'unreachable';
export type TemplateKey = 'docs' | 'cand' | 'fixed' | 'remind' | 'retry';
export type NextAction = {
  what: string;
  why: string;
  /** 大きなボタン（form＝記録の入力欄を開く／op＝そのまま実行） */
  primary: { label: string; form?: FormKind; op?: Op; disabled?: string } | null;
  extra: { label: string; form?: FormKind; op?: Op; disabled?: boolean }[];
  templates: TemplateKey[];
};

export function nextActionOf(l: PipelineLead, now = Date.now()): NextAction {
  const r = l.records;
  if (l.side_state === 'lost') {
    return { what: '対応なし（見送り中）', why: `理由：${r.side?.reason ?? '—'}。状況が変わったら「再開する」で止めた段階に戻せます。`, primary: null, extra: [], templates: [] };
  }
  if (l.side_state === 'unreachable') {
    const d = daysSince(l.side_at, now);
    return {
      what: d >= 3 ? 'もう一度連絡する' : `${3 - d}日後にもう一度連絡する`,
      why: `連絡した回数：${l.contact_tries}回。つながったら「つながった → 再開」で止めた段階に戻します。`,
      primary: { label: 'もう一度連絡した（回数を記録）', op: 'retry' }, extra: [], templates: ['retry'],
    };
  }
  switch (l.stage) {
    case 'new':
      return { what: '資料を送る', why: '申込から1〜3営業日以内にご連絡する約束（自動返信）です。メールかLINEで資料を送り、その日時と経路を記録します。', primary: { label: '資料を送った → 記録して次へ', form: 'docs' }, extra: [], templates: ['docs'] };
    case 'docs':
      return { what: 'オンライン相談の候補日を3つ送る', why: '資料送付から2〜3日以内に、相談（30分ほど・Google Meet など）の候補日を3つご提示します。', primary: { label: '候補日を送った → 記録して次へ', form: 'cand' }, extra: [], templates: ['cand'] };
    case 'schedule': {
      if (r.fix?.at) {
        const until = Date.parse(r.fix.at) - now;
        const rem = r.remind ? `前日リマインド送信済み（${fmtJst(r.remind.at)}）。` : until > 0 && until < 2 * DAY ? '前日のリマインドを送りましょう。' : '';
        return {
          what: until > 0 ? `面談する（${fmtJst(r.fix.at)}）` : '面談した？ → 面談メモを残す',
          why: `確定：${fmtJstLong(r.fix.at)}・${r.fix.method}。${rem}`,
          primary: { label: '面談した → メモを残して次へ', form: 'memo' },
          extra: [{ label: r.remind ? 'リマインド送信済み' : '前日リマインドを送った（記録）', op: 'remind', disabled: !!r.remind }, { label: '日程を変更する', op: 'reschedule' }],
          templates: ['remind', 'fixed'],
        };
      }
      const list = (r.cand?.list ?? []).map(fmtJst).join('／') || '—';
      return { what: '確定日時を入れる', why: `候補日：${list}${r.cand?.via ? `（${r.cand.via}で送付）` : ''}。返事が来たら確定日時を入れ、確定のご連絡をします。`, primary: { label: '確定日時を入れる', form: 'fix' }, extra: [{ label: '候補日を出し直す', form: 'cand' }], templates: ['fixed'] };
    }
    case 'meeting':
      return { what: '面談メモを残す', why: '面談で聞いたこと（兼業・資金・エリア・温度感・宿題）を残し、審査・条件確認へ進めます。', primary: { label: '面談メモを残して次へ', form: 'memo' }, extra: [], templates: [] };
    case 'review':
      return { what: '審査書類と条件を確認する', why: '本人確認書類（法人は登記簿・印鑑証明）・古物商許可・活動エリア・費用と契約内容の合意を確認します。書類が未確認のときは、理由を残すと進めます。', primary: { label: '審査OK・条件確定 → 契約へ', form: 'review' }, extra: [], templates: [] };
    case 'contract':
      if (r.contract?.sent_at) return { what: '契約の締結を確認する', why: `契約書を送付済み（${fmtJst(r.contract.sent_at)}${r.contract.service ? `・${r.contract.service}` : ''}）。署名が済んだら締結日を記録します。`, primary: { label: '締結を確認した → 発行へ', form: 'contract_signed' }, extra: [], templates: [] };
      return { what: '契約書を送る', why: '条件が確定した内容で契約書を送り、送った日を記録します（「電子契約書を作る」からBUYMOの電子契約で送れます。紙で交わすときも、ここに記録します）。', primary: { label: '契約書を送った（記録）', form: 'contract_sent' }, extra: [], templates: [] };
    case 'issue':
      return l.user_id
        ? { what: '加盟店として発行する', why: '加盟店アカウントを作成し、業者メニューを開放します（今までの「加盟店として発行」と同じ処理）。', primary: { label: '加盟店として発行', op: 'issue' }, extra: [], templates: [] }
        : { what: '会員登録をお願いする', why: '発行には本人の会員登録が必要です。申込と同じメールアドレスでの登録をご案内し、登録（メールの確認まで）が済んだら発行を押します。同じメールアドレスの会員と自動でつなぎます。', primary: { label: '加盟店として発行', op: 'issue' }, extra: [], templates: [] };
    case 'training':
      if (r.training?.start) return { what: '開始済み', why: `開始日：${fmtJstDay(r.training.start)}。`, primary: null, extra: [], templates: [] };
      if (r.training?.date) return { what: '研修後に開始日を入れる', why: `研修：${fmtJstDay(r.training.date)}〜。終わったら開始日を記録します。`, primary: { label: '開始日を入れる → 完了', form: 'start' }, extra: [], templates: [] };
      return { what: '研修日を決める', why: '参加する研修の回を決めて、初日を記録します。', primary: { label: '研修日を入れる', form: 'training_date' }, extra: [], templates: [] };
  }
}

// ── 操作（状態の変化） ─────────────────────────────────
export type Op =
  | 'docs' | 'cand' | 'fix' | 'remind' | 'reschedule' | 'memo' | 'review' | 'contract_sent' | 'contract_signed'
  | 'issue' | 'training_date' | 'start' | 'lost' | 'unreachable' | 'retry' | 'resume' | 'back'
  | 'campaign_stop' | 'campaign_resume';
export const OPS: Op[] = ['docs', 'cand', 'fix', 'remind', 'reschedule', 'memo', 'review', 'contract_sent', 'contract_signed', 'issue', 'training_date', 'start', 'lost', 'unreachable', 'retry', 'resume', 'back', 'campaign_stop', 'campaign_resume'];

export type OpInput = Record<string, string | string[] | undefined>;

/** DB に書く差分（status は段階から決めた値。campaign_status は変えるときだけ） */
export type LeadPatch = {
  stage: StageKey;
  stage_at: string;
  side_state: SideState | null;
  side_prev_stage: StageKey | null;
  side_at: string | null;
  contact_tries: number;
  records: LeadRecords;
  status: 'new' | 'contacted' | 'converted' | 'closed';
  campaign_status?: string;
};
export type OpResult = { ok: true; patch: LeadPatch; log: string } | { ok: false; error: string };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? '').toString().trim();
const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []).map((s) => String(s).trim()).filter(Boolean);
const pick = <T extends readonly string[]>(v: string, opts: T, dflt: T[number]): T[number] => ((opts as readonly string[]).includes(v) ? (v as T[number]) : dflt);
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

/** ステップメールを再開してよいか（①・止まっている・連絡つかずから戻した／①で手動停止したもの・送り終えていない） */
export function canResumeCampaign(l: PipelineLead): boolean {
  if (l.stage !== 'new' || l.side_state) return false;
  if (l.campaign_status !== 'stopped') return false;
  if ((l.offers_sent ?? 0) >= 4) return false;
  return l.records.campaign_stop === 'unreachable' || l.records.campaign_stop === 'manual';
}

/**
 * 操作を状態に当てはめる。入力の検証もここで行う（画面とサーバーで同じ規則）。
 * issue（発行）は加盟店の作成をサーバー側で行ったあと、dealer_id を input に入れて呼ぶ。
 */
export function applyOp(l: PipelineLead, op: Op, input: OpInput = {}, now: Date = new Date(), by: string | null = null): OpResult {
  const nowIso = now.toISOString();
  const r: LeadRecords = JSON.parse(JSON.stringify(l.records ?? {}));
  let stage = l.stage;
  let stageAt = l.stage_at;
  let side = l.side_state;
  let prev = l.side_prev_stage;
  let sideAt = l.side_at;
  let tries = l.contact_tries;
  let campaign: string | undefined;
  let log = '';
  const err = (error: string): OpResult => ({ ok: false, error });
  const need = (cond: boolean, msg: string) => (cond ? null : msg);
  const moveTo = (k: StageKey) => { stage = k; stageAt = nowIso; };
  const inSide = !!l.side_state;
  const at = (k: StageKey) => !inSide && l.stage === k;

  if (!OPS.includes(op)) return err('この操作はできません。');
  const sideOps: Op[] = ['resume', 'retry', 'lost', 'campaign_stop'];
  if (inSide && !sideOps.includes(op)) return err('見送り・連絡つかずの間は、先に「再開」してください。');

  switch (op) {
    case 'docs': {
      const m = need(at('new'), '①新規受付の申込だけ記録できます。'); if (m) return err(m);
      const t = parseJstLocal(one(input.at)); if (!t) return err('送った日時を入れてください。');
      const via = pick(one(input.via), VIA_OPTIONS, 'メール');
      const what = clip(one(input.what) || '事業資料（PDF）', 100);
      r.docs = { at: t, via, what };
      moveTo('docs'); log = `②資料を送った（${via}・${what}）`;
      break;
    }
    case 'cand': {
      const m = need(at('docs') || (at('schedule') && !r.fix), '②資料送付・③日程調整（返事待ち）の申込だけ記録できます。'); if (m) return err(m);
      const raw = [one(input.c1), one(input.c2), one(input.c3)].filter(Boolean);
      const list = raw.map(parseJstLocal);
      if (!list.length) return err('候補日を1つ以上入れてください。');
      if (list.some((x) => !x)) return err('候補日の形式が正しくありません。');
      const via = pick(one(input.via), VIA_OPTIONS, 'メール');
      r.cand = { at: nowIso, via, list: list as string[] };
      delete r.fix; delete r.remind;
      moveTo('schedule'); log = `③候補日を${list.length}つ送った（${via}）`;
      break;
    }
    case 'fix': {
      const m = need(at('schedule'), '③日程調整の申込だけ記録できます。'); if (m) return err(m);
      const t = parseJstLocal(one(input.at)); if (!t) return err('確定日時を入れてください。');
      const method = pick(one(input.method), METHOD_OPTIONS, 'Google Meet');
      const url = one(input.url);
      if (url && !/^https:\/\/\S+$/.test(url)) return err('URL は https:// から始まる形で入れてください。');
      r.fix = { at: t, method, url: clip(url, 300) || undefined, set_at: nowIso };
      delete r.remind;
      stageAt = nowIso; log = `③日時が確定（${fmtJst(t)}・${method}）`;
      break;
    }
    case 'remind': {
      const m = need(at('schedule') && !!r.fix, '確定日時を入れてから記録してください。'); if (m) return err(m);
      if (r.remind) return err('前日リマインドは記録済みです。');
      r.remind = { at: nowIso }; log = '③前日リマインドを送った（記録）';
      break;
    }
    case 'reschedule': {
      const m = need(at('schedule') && !!r.fix, '確定日時がありません。'); if (m) return err(m);
      delete r.fix; delete r.remind; stageAt = nowIso; log = '③日程を変更（確定日時を取り消し、返事待ちに戻した）';
      break;
    }
    case 'memo': {
      const m = need((at('schedule') && !!r.fix) || at('meeting'), '③で日時が確定した申込か、④面談実施の申込だけ記録できます。'); if (m) return err(m);
      const text = clip(one(input.text), 4000); if (!text) return err('面談メモを入れてください。');
      const temp = pick(one(input.temp), TEMP_OPTIONS, 'ふつう');
      r.memo = { at: nowIso, text, temp };
      moveTo('review'); log = `④面談メモを残した（温度感：${temp}）`;
      break;
    }
    case 'review': {
      const m = need(at('review'), '⑤審査・条件確認の申込だけ記録できます。'); if (m) return err(m);
      const checks = many(input.checks).filter((c) => (REVIEW_CHECKS as readonly string[]).includes(c));
      if (REVIEW_REQUIRED.some((c) => !checks.includes(c))) return err('「活動エリアの確定」と「条件（費用・契約内容）の合意」にチェックしてください。');
      const unchecked: { label: string; reason: string }[] = [];
      for (const d of REVIEW_DOCS) {
        if (checks.includes(d.check)) continue;
        const reason = clip(one(input[d.field]), 200);
        if (!reason) return err(`「${d.label}」を確認してチェックするか、未確認の理由を入れてください。`);
        unchecked.push({ label: d.label, reason });
      }
      const area = clip(one(input.area), 200);
      r.review = { at: nowIso, area: area || undefined, checks, ...(unchecked.length ? { unchecked } : {}) };
      moveTo('contract'); log = `⑤審査OK・条件確定${area ? `（エリア：${area}）` : ''}${unchecked.length ? `（未確認：${unchecked.map((u) => u.label).join('・')}）` : ''}`;
      break;
    }
    case 'contract_sent': {
      const m = need(at('contract'), '⑥契約の申込だけ記録できます。'); if (m) return err(m);
      const t = parseJstLocal(one(input.at)); if (!t) return err('送った日時を入れてください。');
      const service = clip(one(input.service), 100);
      r.contract = { ...(r.contract ?? {}), sent_at: t, service: service || undefined };
      stageAt = nowIso; log = `⑥契約書を送った${service ? `（${service}）` : ''}`;
      break;
    }
    case 'contract_signed': {
      const m = need(at('contract') && !!r.contract?.sent_at, '契約書を送った記録のあとに記録してください。'); if (m) return err(m);
      const t = parseJstLocal(one(input.at)); if (!t) return err('締結日を入れてください。');
      r.contract = { ...(r.contract ?? {}), signed_at: t };
      moveTo('issue'); log = '⑥契約の締結を確認した';
      break;
    }
    case 'issue': {
      const m = need(at('issue'), '⑦加盟店として発行の申込だけ発行できます。'); if (m) return err(m);
      if (!l.user_id) return err('発行には本人の会員登録が必要です。');
      r.issue = { at: nowIso, dealer_id: one(input.dealer_id) || null };
      moveTo('training'); log = '⑦加盟店として発行';
      campaign = 'converted';
      break;
    }
    case 'training_date': {
      const m = need(at('training') && !r.training?.start, '⑧研修・開始の申込だけ記録できます。'); if (m) return err(m);
      const t = parseJstLocal(one(input.at)); if (!t) return err('研修の初日を入れてください。');
      r.training = { ...(r.training ?? {}), date: t };
      stageAt = nowIso; log = `⑧研修日を決めた（${fmtJstDay(t)}〜）`;
      break;
    }
    case 'start': {
      const m = need(at('training') && !!r.training?.date && !r.training?.start, '研修日を入れてから記録してください。'); if (m) return err(m);
      const t = parseJstLocal(one(input.at)); if (!t) return err('開始日を入れてください。');
      r.training = { ...(r.training ?? {}), start: t };
      stageAt = nowIso; log = `⑧開始（${fmtJstDay(t)}）`;
      break;
    }
    case 'lost': {
      if (l.side_state === 'lost') return err('すでに見送りです。');
      if (!inSide && l.stage === 'training' && r.training?.start) return err('開始済みの申込は見送りにできません。');
      const reason = pick(one(input.reason), LOST_REASONS, 'その他');
      const memo = clip(one(input.memo), 300);
      const full = reason + (memo ? `（${memo}）` : '');
      if (!inSide) prev = l.stage;
      side = 'lost'; sideAt = nowIso;
      r.side = { reason: full, at: nowIso };
      if (r.campaign_stop !== 'advanced') r.campaign_stop = 'lost';
      log = `見送り（${full}）`;
      break;
    }
    case 'unreachable': {
      if (inSide) return err('先に「再開」してください。');
      if (l.stage === 'training' && r.training?.start) return err('開始済みの申込は連絡つかずにできません。');
      const n = Number.parseInt(one(input.tries), 10);
      if (!(n >= 1 && n <= 99)) return err('連絡した回数を1以上で入れてください。');
      const memo = clip(one(input.memo), 300);
      prev = l.stage; side = 'unreachable'; sideAt = nowIso; tries = n;
      r.side = { reason: memo || `連絡${n}回、反応なし`, at: nowIso };
      if (r.campaign_stop !== 'advanced') r.campaign_stop = 'unreachable';
      log = `連絡つかず（${r.side.reason}）`;
      break;
    }
    case 'retry': {
      if (l.side_state !== 'unreachable') return err('連絡つかずの申込だけ記録できます。');
      tries = l.contact_tries + 1; sideAt = nowIso; log = `もう一度連絡した（${tries}回目）`;
      break;
    }
    case 'resume': {
      if (!inSide) return err('見送り・連絡つかずの申込だけ再開できます。');
      const back = prev ?? l.stage;
      log = `${SIDE_LABEL[l.side_state as SideState]}から再開（${stageTitle(back)}に戻した）`;
      stage = back; stageAt = nowIso; side = null; prev = null; sideAt = null;
      break;
    }
    case 'back': {
      const i = stageIndex(l.stage);
      if (i <= 0) return err('これより前の段階はありません。');
      if (l.stage === 'training' && (r.issue || l.status === 'converted')) return err('発行済みのため戻せません（加盟店の取り消しは加盟店管理で行ってください）。');
      const to = STAGE_KEYS[i - 1];
      moveTo(to); log = `1つ前に戻した（${stageTitle(to)}）`;
      break;
    }
    case 'campaign_stop': {
      if (l.campaign_status !== 'active') return err('ステップメールは配信中ではありません。');
      campaign = 'stopped';
      if (r.campaign_stop !== 'advanced') r.campaign_stop = 'manual';
      log = 'ステップメールを手動で止めた';
      break;
    }
    case 'campaign_resume': {
      if (!canResumeCampaign(l)) return err('このステップメールは再開できません（②以降へ進んだ申込・見送り・送り終えたものは止めたままにします）。');
      campaign = 'active'; delete r.campaign_stop;
      log = 'ステップメールを再開した';
      break;
    }
  }

  // ステップメールを止める（安全側：②以降・連絡つかず・見送り）
  if (stageIndex(stage) >= 1) r.campaign_stop = 'advanced';
  const status = statusFor(stage, side);
  const current = campaign ?? l.campaign_status ?? 'active';
  if (current === 'active' && (status !== 'new' || side)) campaign = 'stopped';
  if (status === 'converted' && current !== 'converted') campaign = 'converted';

  r.log = [...(r.log ?? []), { at: nowIso, t: log, by }].slice(-60);
  return {
    ok: true,
    log,
    patch: {
      stage, stage_at: stageAt, side_state: side, side_prev_stage: side ? prev : null, side_at: side ? sideAt : null,
      contact_tries: tries, records: r, status, ...(campaign && campaign !== l.campaign_status ? { campaign_status: campaign } : {}),
    },
  };
}

/** ステップメールの日次処理で、この申込への送信を止めるべきか（段取りの段階を見る。安全側）。 */
export function campaignBlockedByPipeline(row: { status?: string | null; stage?: string | null; side_state?: string | null; records?: unknown }): boolean {
  if (row.status && row.status !== 'new') return true;
  if (row.stage && row.stage !== 'new') return true;
  if (row.side_state) return true;
  const rec = row.records as LeadRecords | null | undefined;
  if (rec && rec.campaign_stop === 'advanced') return true;
  return false;
}
