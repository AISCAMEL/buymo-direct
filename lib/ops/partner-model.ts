// 事業者の区分（無料登録店・加盟店・SV）と課金の発生タイミング。法務最終確認前の案。
// 【確定方針 2026-12-17】C 段階型：無料登録→審査→料金表への電子契約同意→掲載店として問い合わせごとの成果課金→加盟店へ切り替えた時点で初めて固定費。
// 金額は持たない（加盟金・保証金・月額・手数料・単価はすべて未確定）。課金が「いつ・誰に」発生するかだけを定義する。docs/legal/11-partner-model.md。

export type Decision = 'decided' | 'tentative' | 'legal';

export type Tier = 'registered' | 'listing' | 'franchise';
export const TIER_LABEL: Record<Tier, string> = {
  registered: '無料登録（審査中）',
  listing: '掲載店（無料登録・掲載中）',
  franchise: 'BUYMO加盟店',
};

/** 区分ごとにできること（権限・表示・案件配分・優先表示） */
export const TIER_ACCESS: { item: string; registered: string; listing: string; franchise: string }[] = [
  { item: '在庫の掲載', registered: '審査後に開始', listing: 'できる', franchise: 'できる' },
  { item: 'お客様からの問い合わせ', registered: '受けられない', listing: '受けられる（成果課金）', franchise: '受けられる' },
  { item: 'BUYMOの名称・看板', registered: '使えない', listing: '使えない（「BUYMO掲載店」の表示のみ）', franchise: '使える（基準に沿って）' },
  { item: '買取案件の配分', registered: 'なし', listing: 'なし', franchise: 'あり（エリア・対応力で配分）' },
  { item: '優先表示', registered: 'なし', listing: 'なし（並びは公開した基準どおり）', franchise: '基準を満たす場合あり（「加盟店」と表示）' },
  { item: 'BUYMOのチャット代行（担当者がお客様対応）', registered: 'なし', listing: 'なし（自社で対応）', franchise: 'あり（配分前の一次対応）' },
  { item: '研修・SVの支援', registered: 'なし', listing: 'なし（マニュアルのみ）', franchise: 'あり' },
  { item: '管理画面', registered: '申込状況だけ', listing: '問い合わせ・在庫・請求', franchise: '案件・予定・書類・名義変更・入金・会計・請求' },
];

/** 課金が発生するタイミング（金額はすべて未確定） */
export type ChargeKind = 'inquiry' | 'joining_fee' | 'deposit' | 'monthly' | 'case_fee' | 'chat_handled' | 'option';
export const CHARGE_LABEL: Record<ChargeKind, string> = {
  inquiry: '問い合わせごとの料金',
  joining_fee: '加盟金（初期費用）',
  deposit: '保証金',
  monthly: '月額',
  case_fee: '配分案件の手数料',
  chat_handled: '担当者のチャット対応の料金',
  option: '任意の有料支援（出張研修など）',
};

/** status は「設けるか・額」の確定状況。発生のタイミング（when）は C 段階型として確定（timing: 'decided'）。 */
export type ChargeRule = { kind: ChargeKind; tiers: Tier[]; when: string; status: Decision; timing: Decision; note?: string };

export const CHARGE_RULES: ChargeRule[] = [
  { kind: 'inquiry', tiers: ['listing'], when: 'お客様から有効な問い合わせが届いたとき（料金表に同意した後に限る）', status: 'decided', timing: 'decided', note: '2026-12-17決定。重複・無効は除く。単価は未確定' },
  { kind: 'joining_fee', tiers: ['franchise'], when: '加盟店への切替契約が成立したとき（請求）。支払いは営業開始の前', status: 'tentative', timing: 'decided', note: '設けるか・額は未確定（ゼロベースで比較中）' },
  { kind: 'deposit', tiers: ['franchise'], when: '切替契約の成立時に預かり、契約終了時に未払いと相殺して返還', status: 'tentative', timing: 'decided', note: '設けるか・額は未確定' },
  { kind: 'monthly', tiers: ['franchise'], when: '営業開始（研修修了）の翌月分から', status: 'tentative', timing: 'decided', note: '設けるか・額は未確定。切替の月は請求しない案' },
  { kind: 'case_fee', tiers: ['franchise'], when: '配分した買取案件が成約したとき（成約しなければ発生しない）', status: 'tentative', timing: 'decided', note: '料率・額は未確定' },
  { kind: 'chat_handled', tiers: ['franchise'], when: '担当者がチャットで一次対応した案件を加盟店に渡し、加盟店が受付したとき', status: 'tentative', timing: 'decided', note: '配分案件の手数料に含めるか別にするか未確定' },
  { kind: 'option', tiers: ['listing', 'franchise'], when: '事業者が申し込んだときだけ（事前に見積りと同意）', status: 'tentative', timing: 'decided' },
];

export const chargesFor = (tier: Tier) => CHARGE_RULES.filter((r) => r.tiers.includes(tier));

// ── 加盟店への切替 ─────────────────────────────────────────
export const SWITCH_STEPS = [
  { key: 'apply', label: '切替申請', who: '無料登録店', note: '管理画面から申請。申請だけでは費用はかからない' },
  { key: 'disclose', label: '事前説明・開示', who: 'BUYMO', note: '契約前に、費用・期間・解約・配分ルールを書面で説明【要法務：中小小売商業振興法の開示】' },
  { key: 'review', label: '審査', who: 'BUYMO', note: '古物商許可・実績・苦情・対応エリア・体制' },
  { key: 'contract', label: '切替契約（電子契約）', who: '双方', note: 'ここで初めて加盟店の費用（設ける場合）が発生' },
  { key: 'training', label: '研修', who: '加盟店', note: '修了まではBUYMOの名称で営業しない' },
  { key: 'open', label: '営業開始', who: 'BUYMO', note: '看板・配分・優先表示を有効化。問い合わせごとの料金は止める' },
] as const;
export type SwitchStep = (typeof SWITCH_STEPS)[number]['key'];

export type SwitchCheck = { key: string; label: string; ok: boolean };
/** 切替申請ができる条件（案） */
export function switchEligibility(o: { listingMonths: number; unpaid: boolean; openComplaints: number; hasKobutsuLicense: boolean; agreedDisclosure: boolean }): { ok: boolean; checks: SwitchCheck[] } {
  const checks: SwitchCheck[] = [
    { key: 'license', label: '古物商許可がある', ok: o.hasKobutsuLicense },
    { key: 'months', label: `掲載店として［${SWITCH_MIN_MONTHS.value}］か月以上（未確定）`, ok: o.listingMonths >= SWITCH_MIN_MONTHS.value },
    { key: 'unpaid', label: '未払いがない', ok: !o.unpaid },
    { key: 'complaints', label: '対応中の苦情がない', ok: o.openComplaints === 0 },
    { key: 'disclosure', label: '事前説明を受け、確認した', ok: o.agreedDisclosure },
  ];
  return { ok: checks.every((c) => c.ok), checks };
}
export const SWITCH_MIN_MONTHS = { value: 0, status: 'tentative' as Decision, note: '掲載期間を条件にするか未確定（0＝条件なし）' };

/** 切替の前後で、どの料金が動いているか */
export function activeCharges(stage: SwitchStep | 'none'): ChargeKind[] {
  const i = stage === 'none' ? -1 : SWITCH_STEPS.findIndex((s) => s.key === stage);
  const contracted = i >= SWITCH_STEPS.findIndex((s) => s.key === 'contract');
  const opened = i >= SWITCH_STEPS.findIndex((s) => s.key === 'open');
  if (!contracted) return ['inquiry'];
  if (!opened) return ['inquiry', 'joining_fee', 'deposit']; // 研修中は掲載店のまま
  return ['monthly', 'case_fee', 'chat_handled'];
}

// ── チャットの課金 ─────────────────────────────────────────
export type ChatEvent = {
  /** 誰が相手か */
  from: 'customer';
  /** 誰が対応したか */
  handledBy: 'shop' | 'buymo_staff';
  tier: Tier;
  /** 同じお客様・同じ店舗の最初のやりとりか */
  firstContact: boolean;
  /** 重複・無効の判定（listing-inquiry の判定結果） */
  valid: boolean;
  /** 料金表への同意があるか */
  consented: boolean;
  /** 今月の課金済み件数と上限 */
  monthCount: number;
  monthCap: number | null;
  /** 担当者の一次対応を受けた案件を加盟店が受付したか */
  accepted?: boolean;
};
export type ChatCharge = { charge: boolean; who: 'none' | 'shop' | 'franchise'; kind?: ChargeKind; reason: string };

/** お客様には課金しない。事業者への課金は、同意があり、上限の範囲内で、有効な最初のやりとりに限る。 */
export function chatCharge(e: ChatEvent): ChatCharge {
  if (e.tier === 'registered') return { charge: false, who: 'none', reason: '審査中は問い合わせを受けない' };
  if (!e.consented) return { charge: false, who: 'none', reason: '料金表への同意がないため課金しない（同意を求める）' };
  if (e.tier === 'listing') {
    if (e.handledBy !== 'shop') return { charge: false, who: 'none', reason: '掲載店の問い合わせは自社対応。担当者の代行はしない' };
    if (!e.firstContact) return { charge: false, who: 'none', reason: '2通目以降のやりとりは無料' };
    if (!e.valid) return { charge: false, who: 'none', reason: '重複・無効のため課金しない' };
    if (e.monthCap != null && e.monthCount >= e.monthCap) return { charge: false, who: 'none', reason: '今月の上限に達したため課金しない（掲載は一時停止を選べる）' };
    return { charge: true, who: 'shop', kind: 'inquiry', reason: '有効な問い合わせ（最初のやりとり）' };
  }
  // franchise
  if (e.handledBy === 'buymo_staff') {
    if (!e.accepted) return { charge: false, who: 'none', reason: '担当者の一次対応だけでは課金しない（加盟店が受付したら）' };
    return { charge: true, who: 'franchise', kind: 'chat_handled', reason: '担当者が一次対応した案件を受付（配分案件の手数料に含める案もあり）' };
  }
  return { charge: false, who: 'none', reason: '加盟店が自分で受けたチャットは月額・配分の手数料の範囲（追加課金なし）' };
}

export const CHAT_RULES = [
  'お客様（相談・査定の依頼をする人）には、チャットの料金はかからない。',
  '掲載店：最初のやりとり1件だけが課金の対象。2通目以降・重複・無効は無料。',
  '課金は、料金表（単価）に電子契約で同意した後に限る。同意前の問い合わせは受け付けない（掲載を開始しない）。',
  '月の上限（件数または額）を事業者が設定できる。上限に達したら、それ以上は課金しない。掲載を一時停止するかは事業者が選ぶ。',
  '請求は月末締め・翌月に請求書。明細に問い合わせごとの日時・判定を載せ、7日以内に申立てできる。',
  '加盟店：担当者がチャットで一次対応した案件は、加盟店が受付したときに初めて課金（配分案件の手数料に含めるか未確定）。',
];

// ── SV（スーパーバイザー） ────────────────────────────────
export type SvKind = 'hq_staff' | 'franchise_sv';
export const SV_KIND_LABEL: Record<SvKind, string> = {
  hq_staff: 'BUYMO運営のスタッフがSV',
  franchise_sv: '加盟店がSVの役割を受託（業務委託）',
};
export const SV_DUTIES: { duty: string; billable: 'included' | 'option' | 'paid_to_sv' | 'never'; note?: string }[] = [
  { duty: '担当エリアの加盟店の案件確認（止まっている案件・期限）', billable: 'included' },
  { duty: '研修・同行（加盟店契約の範囲の回数）', billable: 'included', note: '回数は未確定' },
  { duty: '追加の出張研修・現地での査定同行', billable: 'option', note: '事前に見積りと同意。額は未確定' },
  { duty: 'お客様からのチャットの一次対応（配分前）', billable: 'included', note: '加盟店が受付したときの扱いはチャット課金のルール' },
  { duty: '書類・名義変更の確認・助言', billable: 'included' },
  { duty: '苦情・トラブルの一次対応', billable: 'never', note: 'BUYMOの品質管理として行う' },
  { duty: '加盟店がSVを受託した場合の業務（他店の支援・エリアの案件確認）', billable: 'paid_to_sv', note: 'BUYMOから業務委託の報酬を支払う。額は未確定' },
];
export const BILLABLE_LABEL = { included: '加盟店の費用に含む（追加なし）', option: '任意・有料（事前同意）', paid_to_sv: 'BUYMOがSVに報酬を払う', never: '課金しない' } as const;

/** SVを受託した加盟店に守ってもらうこと（利益相反の防止） */
export const SV_GUARDS = [
  '担当エリアの案件を自店に回さない（配分はBUYMOのルールどおり。SVは配分を決めない）',
  '他店の顧客情報・仕入値を自店の営業に使わない（秘密保持）',
  '業務委託であり雇用ではない：作業の時間・方法を細かく指示しない【要法務：偽装請負・労働者性】',
  '報酬と自店の加盟店費用は別々に請求・支払い（相殺する場合は合意書面）',
];

// ── ゼロベースの比較 ──────────────────────────────────────
export type PlanKey = 'A' | 'B' | 'C';
/** 採否：C を確定方針として採用（2026-12-17）。A・B は採用しない比較記録として残す。 */
export type PlanStatus = 'adopted' | 'rejected';
export const PLAN_STATUS_LABEL: Record<PlanStatus, string> = { adopted: '採用（確定方針）', rejected: '不採用（比較記録）' };
export const PLAN_DECIDED_AT = '2026-12-17';
export const PLANS: { key: PlanKey; name: string; fixed: string; variable: string; pros: string[]; cons: string[]; recover: string; status: PlanStatus; whyNot?: string; recommended?: boolean }[] = [
  {
    key: 'A', name: '加盟金ゼロ・月額ゼロ・成果課金のみ',
    fixed: 'なし', variable: '配分案件の成約ごと（＋担当者のチャット対応を受付したとき）',
    pros: ['加盟の壁が低く、店舗数を増やしやすい', '返金・解約時の争いが起きにくい', '「売れたら払う」で説明しやすい'],
    cons: ['収入が案件数に左右され、研修・SV・広告の費用を先に回収できない', '加盟店の本気度にばらつきが出やすい', '案件が少ないエリアでは赤字になりやすい'],
    recover: '成約ごとの手数料。研修・同行は任意の有料支援で実費を回収',
    status: 'rejected',
    whyNot: '研修・SV・広告の費用を先に回収できず、加盟店の本気度もそろいにくいため',
  },
  {
    key: 'B', name: '加盟金あり・月額あり（＋手数料）',
    fixed: '加盟金・保証金・月額', variable: '配分案件の手数料',
    pros: ['収入が安定し、研修・SV・広告に先に投資できる', '加盟店の本気度が高い', '店舗数を絞って品質を保ちやすい'],
    cons: ['加盟の壁が高い', '契約前の開示・説明の負担が大きく、返金・解約の争いが起きやすい【要法務】', '案件が少ないと「払ったのに来ない」不満になりやすい'],
    recover: '加盟金で初期費用（研修・看板）、月額でSV・システム・広告',
    status: 'rejected',
    whyNot: '入口の壁が高く、開示・返金の負担が大きいうえ、販売店を無料で集める方針と合わないため',
  },
  {
    key: 'C', name: '段階型：無料登録→掲載店（問い合わせ課金）→加盟店に切り替えた時点で固定費',
    fixed: '加盟店に切り替えた時点から（加盟金は研修・看板の実費相当まで、月額は営業開始の翌月から。いずれも額は未確定）',
    variable: '掲載店：問い合わせごと／加盟店：配分案件の成約ごと',
    pros: ['入口は無料で店舗が集まりやすい', '掲載店の実績を見てから加盟店に誘えるので、ミスマッチが減る', '「切り替えたときに課金」の考え方とそろう', '固定費は配分・看板・SVという見返りがある段階だけ'],
    cons: ['料金体系が2段になり、説明と画面の作り込みが要る', '掲載店のまま留まる店が多いと、加盟店の収入が伸びにくい'],
    recover: '掲載店の問い合わせ料金で運営費、加盟店の初期費用で研修・看板の実費、月額と成約手数料でSV・広告',
    status: 'adopted',
    recommended: true,
  },
];

// ── 確定方針（C 段階型）の流れ ───────────────────────────────
/** 段階ごとに「このとき何の料金が始まるか」。金額は持たない。 */
export const C_FLOW: { n: number; label: string; who: string; charge: string; starts: 'none' | 'consent' | 'variable' | 'fixed' | 'switch' }[] = [
  { n: 1, label: '無料登録', who: '販売店・買取店', charge: '料金なし', starts: 'none' },
  { n: 2, label: '審査', who: 'BUYMO', charge: '料金なし', starts: 'none' },
  { n: 3, label: '料金表に電子契約で同意', who: '販売店・買取店', charge: '同意だけ（単価は審査後に個別案内）', starts: 'consent' },
  { n: 4, label: '掲載開始（掲載店）', who: 'BUYMO', charge: '掲載は無料', starts: 'none' },
  { n: 5, label: '問い合わせが届く', who: 'お客様 → 掲載店', charge: 'ここから問い合わせごとの成果課金', starts: 'variable' },
  { n: 6, label: '加盟店への切替契約', who: '双方（任意・申請制）', charge: 'ここで初めて固定費（加盟金・保証金を設ける場合）', starts: 'fixed' },
  { n: 7, label: '研修修了・営業開始', who: 'BUYMO', charge: '問い合わせごとの料金を止め、月額（翌月分から）・配分案件の手数料へ', starts: 'switch' },
];

export const C_POLICY = {
  name: 'C 段階型（確定方針）',
  decidedAt: PLAN_DECIDED_AT,
  short: '無料登録→審査→料金表に電子契約で同意→掲載店は問い合わせごとの成果課金→加盟店に切り替えた時点で初めて固定費',
  amounts: '加盟金・保証金・月額・手数料・単価はすべて未確定（設けるかどうかも含む）',
} as const;
