// 運用の中核（申込・おまかせ出品・事業者区分・問い合わせ課金台帳・契約・口コミ・会計・通知）の型と表示名。
// 本番では Supabase の ops_* テーブル（supabase/migrations/20240810_ops_core.sql）に保存する。
// テストモード（Preview）ではブラウザ内に保存し、本番DBには書かない。
// 問い合わせ単価・出品料・成約手数料・契約書の文面は未確定（加盟金・保証金・月額は確定済みで料金設定が管理。この台帳には記録しない）。
// ここでは「どこに何を記録するか」だけを決め、値は設定で変える。

// ── 申込（買取査定／おまかせ出品） ────────────────────────────
export type ApplicationKind = 'kaitori' | 'omakase';
export const APPLICATION_KIND_LABEL: Record<ApplicationKind, string> = { kaitori: '買取査定', omakase: 'おまかせ出品' };

export type KaitoriStatus = 'new' | 'contacted' | 'appraising' | 'quoted' | 'contracted' | 'completed' | 'lost' | 'cancelled';
export type OmakaseStatus = 'new' | 'reviewing' | 'preparing' | 'listed' | 'sold' | 'completed' | 'withdrawn' | 'rejected';
export type ApplicationStatus = KaitoriStatus | OmakaseStatus;

export const STATUS_FLOW: Record<ApplicationKind, { key: ApplicationStatus; label: string; next: ApplicationStatus[]; closed?: boolean }[]> = {
  kaitori: [
    { key: 'new', label: '受付', next: ['contacted', 'lost', 'cancelled'] },
    { key: 'contacted', label: '連絡済み', next: ['appraising', 'lost', 'cancelled'] },
    { key: 'appraising', label: '査定中', next: ['quoted', 'lost', 'cancelled'] },
    { key: 'quoted', label: '査定額を提示', next: ['contracted', 'lost', 'cancelled'] },
    { key: 'contracted', label: '契約済み', next: ['completed', 'cancelled'] },
    { key: 'completed', label: '完了', next: [], closed: true },
    { key: 'lost', label: '見送り', next: [], closed: true },
    { key: 'cancelled', label: '取消', next: [], closed: true },
  ],
  omakase: [
    { key: 'new', label: '受付', next: ['reviewing', 'rejected', 'withdrawn'] },
    { key: 'reviewing', label: '内容の確認中', next: ['preparing', 'rejected', 'withdrawn'] },
    { key: 'preparing', label: '出品の準備中', next: ['listed', 'withdrawn'] },
    { key: 'listed', label: '掲載中', next: ['sold', 'withdrawn'] },
    { key: 'sold', label: '成約', next: ['completed'] },
    { key: 'completed', label: '完了', next: [], closed: true },
    { key: 'withdrawn', label: '取下げ', next: [], closed: true },
    { key: 'rejected', label: 'お受けできない', next: [], closed: true },
  ],
};
export const statusLabel = (kind: ApplicationKind, s: string) => STATUS_FLOW[kind].find((x) => x.key === s)?.label ?? s;
export const nextStatuses = (kind: ApplicationKind, s: string) => STATUS_FLOW[kind].find((x) => x.key === s)?.next ?? [];

export type Vehicle = { maker: string; model: string; year: number | null; mileage_km: number | null; note?: string };

export type Application = {
  id: string;
  no: number;
  kind: ApplicationKind;
  status: ApplicationStatus;
  name: string;
  phone: string | null;
  email: string | null;
  line_linked: boolean;
  prefecture: string | null;
  vehicle: Vehicle;
  /** おまかせ出品の希望（希望価格の目安・売却の時期など。お客様の入力のまま） */
  detail: Record<string, string>;
  /** 担当店（問い合わせを送った事業者） */
  partner_id: string | null;
  /** テストデータ（社内テスト用）。本番の集計・通知から外す */
  is_test: boolean;
  source: string;
  created_at: string;
  updated_at: string;
};

export type ApplicationEvent = { id: string; application_id: string; from_status: string | null; to_status: string; note: string | null; actor: string; at: string };

// ── 通知（送信予定と送信履歴） ─────────────────────────────────
export type NotifyChannel = 'email' | 'line' | 'staff';
export const CHANNEL_LABEL: Record<NotifyChannel, string> = { email: 'メール', line: 'LINE', staff: '社内通知' };
/** test：テストモードのため送らずに記録だけ。skipped：宛先なし等 */
export type NotifyStatus = 'pending' | 'sent' | 'test' | 'failed' | 'skipped';
export const NOTIFY_STATUS_LABEL: Record<NotifyStatus, string> = { pending: '送信待ち', sent: '送信済み', test: 'テスト（送信していない）', failed: '失敗', skipped: '送らない' };
export type Notification = {
  id: string;
  dedupe_key: string;
  channel: NotifyChannel;
  to_address: string | null;
  template: string;
  subject: string;
  body: string;
  ref_type: string;
  ref_id: string;
  status: NotifyStatus;
  attempts: number;
  last_error: string | null;
  created_at: string;
  sent_at: string | null;
};

// ── 事業者（区分は事実から判定する） ───────────────────────────
export type PartnerClass = 'registered' | 'listing' | 'franchise' | 'direct' | 'individual';
export const PARTNER_CLASS_LABEL: Record<PartnerClass, string> = {
  registered: '無料登録（審査・同意前）',
  listing: 'BUYMO掲載店',
  franchise: 'BUYMO加盟店',
  direct: 'BUYMO直営',
  individual: '個人',
};
export type Screening = 'pending' | 'approved' | 'rejected' | 'suspended';
export const SCREENING_LABEL: Record<Screening, string> = { pending: '審査中', approved: '審査通過', rejected: '見送り', suspended: '停止中' };

export type Partner = {
  id: string;
  name: string;
  kind: 'shop' | 'individual';
  /** BUYMOが自ら運営する店舗 */
  is_direct: boolean;
  screening: Screening;
  /** 既存の dealers.id（つなぐ場合） */
  dealer_id: string | null;
  prefecture: string | null;
  created_at: string;
  updated_at: string;
};
export type PartnerEvent = { id: string; partner_id: string; kind: string; detail: string; actor: string; at: string };

// ── 問い合わせ課金台帳 ─────────────────────────────────────────
/** charge：問い合わせ1件の課金／excluded：重複などで課金しない記録／adjustment：取消・返金相当（マイナス） */
export type LedgerKind = 'charge' | 'excluded' | 'adjustment';
export type LedgerEntry = {
  id: string;
  idempotency_key: string;
  partner_id: string;
  application_id: string | null;
  kind: LedgerKind;
  /** 税抜の金額。単価が未確定の間は null（「未確定」） */
  amount: number | null;
  /** 記録した時点の単価（後から単価を変えても過去の記録は変えない） */
  unit_price: number | null;
  month: string;
  reason: string;
  /** adjustment が打ち消す元の記録 */
  reverses_id: string | null;
  actor: string;
  created_at: string;
};

// ── 契約（電子契約サービスは差し替え可能） ──────────────────────
export type ContractStatus = 'draft' | 'sent' | 'signed' | 'declined' | 'cancelled';
export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = { draft: '下書き', sent: '署名待ち', signed: '締結済み', declined: '辞退', cancelled: '取消' };
export type ContractType = 'kaitori_sale' | 'omakase_listing' | 'listing_fee_consent' | 'franchise';
export const CONTRACT_TYPE_LABEL: Record<ContractType, string> = {
  kaitori_sale: '車両の売買（買取）',
  omakase_listing: 'おまかせ出品の委託',
  listing_fee_consent: '掲載店の料金表への同意',
  franchise: '加盟店契約',
};
export type Contract = {
  id: string;
  type: ContractType;
  status: ContractStatus;
  party_type: 'application' | 'partner';
  party_id: string;
  /** 契約書の版（文面は法務確認前。版を記録して、どの文面に同意したか残す） */
  template_version: string;
  provider: string;
  provider_ref: string | null;
  /** 締結済み書面の保管先と内容のハッシュ（改ざん確認用） */
  document_path: string | null;
  document_sha256: string | null;
  document_name: string | null;
  sent_at: string | null;
  signed_at: string | null;
  created_at: string;
  updated_at: string;
};
export type ContractEvent = { id: string; contract_id: string; from_status: string | null; to_status: string; note: string | null; actor: string; at: string };

// ── 口コミ ─────────────────────────────────────────────────────
export type ReviewStatus = 'pending' | 'published' | 'hidden' | 'rejected';
export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = { pending: '審査待ち', published: '公開中', hidden: '非公開', rejected: '掲載しない' };
export type Review = {
  id: string;
  partner_id: string;
  application_id: string;
  author_name: string;
  rating: number;
  body: string;
  status: ReviewStatus;
  /** 自動の確認で見つかった点（審査の参考。自動では消さない） */
  flags: string[];
  moderation_note: string | null;
  reply: string | null;
  reply_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Settings = {
  /** 問い合わせ1件あたりの単価（税抜）。null＝未確定 */
  inquiry_unit_price: number | null;
  /** 月の課金上限件数。null＝上限なし（未確定） */
  monthly_cap: number | null;
  /** 同じお客様からの問い合わせを重複とみなす日数 */
  duplicate_days: number;
  /** 消費税率（会計の仕訳用） */
  tax_rate: number;
  /** 契約書の版（文面は法務確認前） */
  contract_template_version: string;
  /** 使う電子契約サービス。未選定は 'manual'（書面をアップロードして記録） */
  contract_provider: string;
  /** 仕訳の勘定科目（税理士確認前の案） */
  accounts: { receivable: string; revenue: string; tax: string };
};
