// 電子契約のひな形。案件の内容を差し込んで、契約書の全文（文字だけ）を作る。
//
// 決まり
// - 入れるのは、公開済みの規約・料金・キャンセルの決まりと、社内で決定済みの条件だけ。
// - まだ決まっていない条件（支払期限の日数、契約期間 など）は文面に書かず、本部が契約ごとに入力する。未入力なら送れない。
// - 文面を変えたら必ず version を上げる（送付済みの契約は、送付時点の本文のまま残る）。
import { OPERATOR } from '@/lib/operator';

export type ContractType = 'kaitori' | 'c2c_escrow' | 'listing_shop' | 'franchise';
export type PartyRole = 'seller' | 'buyer' | 'shop' | 'franchisee';
export type FieldKind = 'text' | 'long' | 'yen' | 'date';
export type Fields = Record<string, string>;

export type FieldDef = { key: string; label: string; kind: FieldKind; required?: boolean; hint?: string };
export type Template = {
  type: ContractType;
  version: string;
  name: string;
  /** 相手方。BUYMO（合同会社アイズ）は含めない */
  roles: { role: PartyRole; label: string }[];
  /** 個人間売買だけ false（BUYMO は売買の当事者ではない） */
  operatorIsParty: boolean;
  fields: FieldDef[];
  /** 同意のときに1つずつ確認してもらう大事な点 */
  checks: (f: Fields) => string[];
  render: (f: Fields) => string;
  /** 送付前に気をつけること（本部だけに見せる） */
  hqNotes?: string[];
};

export const yen = (v: string | number | null | undefined): string => `${Math.round(Number(v) || 0).toLocaleString('ja-JP')}円`;
const has = (v?: string) => !!v?.trim();
const line = (label: string, v?: string) => (has(v) ? `・${label}：${v!.trim()}` : null);
const list = (...l: (string | null | false)[]) => l.filter(Boolean).join('\n');
const ANTISOCIAL = '各当事者は、自らが暴力団等の反社会的勢力でないこと、これらと関係を有しないことを表明し、確約します。これに反することが分かったときは、相手方は直ちに本契約を解除できます。';
const formation = (who: string) => `本契約は、${who}が画面で本契約書の全文を確認して同意し、合同会社アイズ（BUYMO）が本人確認の完了を確かめたうえで承諾し、契約完了の記録をした時に成立します。契約書はデータで作成し、双方がいつでも見返せるようにします。`;
const OP = `${OPERATOR.companyName}（BUYMO）`;

const VEHICLE: FieldDef[] = [
  { key: 'car_name', label: '車名・グレード', kind: 'text', required: true },
  { key: 'car_type_code', label: '型式', kind: 'text' },
  { key: 'car_vin', label: '車台番号', kind: 'text', required: true },
  { key: 'car_plate', label: '登録番号（ナンバー）', kind: 'text' },
  { key: 'car_year', label: '年式・初度登録', kind: 'text', required: true },
  { key: 'car_mileage', label: '走行距離（申告）', kind: 'text', required: true, hint: '例：52,000km' },
];
const vehicleLines = (f: Fields) => list(line('車名・グレード', f.car_name), line('型式', f.car_type_code), line('車台番号', f.car_vin), line('登録番号', f.car_plate), line('年式・初度登録', f.car_year), line('走行距離（申告）', f.car_mileage));

const KAITORI: Template = {
  type: 'kaitori', version: 'kaitori-2026-12-22', name: '自動車売買契約書（BUYMO買取）',
  roles: [{ role: 'seller', label: '売主（お客様）' }], operatorIsParty: true,
  fields: [
    { key: 'seller_name', label: 'お客様の氏名（会社名）', kind: 'text', required: true },
    { key: 'seller_address', label: 'お客様の住所', kind: 'text', required: true },
    ...VEHICLE,
    { key: 'declared', label: 'お客様の申告内容（修復歴・水没歴・不具合・ローン残債など）', kind: 'long', required: true, hint: '「ない」場合も「修復歴なし」のように書きます' },
    { key: 'price', label: '売買代金', kind: 'yen', required: true },
    { key: 'price_detail', label: '代金の内訳（自動車税・リサイクル預託金の扱いなど）', kind: 'long' },
    { key: 'deposit', label: '手付金（代金の半分まで。なければ 0）', kind: 'yen', required: true },
    { key: 'pay_due', label: '最終のお支払い期限', kind: 'text', required: true, hint: '日数の決まりはまだないため、契約ごとに入れます。例：名義変更の完了を確認した日から3営業日以内' },
    { key: 'handover', label: '引渡しの日と場所', kind: 'text', required: true },
    { key: 'special', label: '個別の取り決め', kind: 'long' },
  ],
  checks: (f) => [
    `売買代金は ${yen(f.price)} で、申告した内容が事実であることが前提です。`,
    `契約した時点では全額は支払われません。必要書類の確認、車の到着と現車確認、名義変更の完了のあとに、最終のお支払いがあります${Number(f.deposit) > 0 ? `（手付金 ${yen(f.deposit)} を除く）` : ''}。`,
    '申告と車の状態が違うときは、話し合いによる代金の調整や、契約の解除・返車になることがあります。',
    '契約のあと引渡しの前にお客様の都合で取りやめる場合は、事務手数料20,000円と、すでにかかった実費が必要です。引渡しのあとは原則として取りやめできません。',
  ],
  render: (f) => `自動車売買契約書

売主 ${f.seller_name}（以下「売主」）と、買主 ${OP}（以下「買主」）は、次の自動車（以下「本車両」）の売買について、以下のとおり契約します。

第1条（本車両）
${vehicleLines(f)}

第2条（申告内容）
売主は、本車両について次のとおり申告します。売買代金は、この申告が事実であることを前提に決めたものです。
${f.declared}

第3条（売買代金）
売買代金は ${yen(f.price)} とします。
${has(f.price_detail) ? f.price_detail : ''}

第4条（契約の成立）
${formation('売主')}

第5条（代金の支払い）
1. 買主は、契約が成立した時点では売買代金の全額を支払いません。次の順に確認を終えたあとに支払います。
（1）必要書類の確認　（2）本車両の到着と現車確認　（3）名義変更の完了の確認
2. 最終の支払い期限は次のとおりとします：${f.pay_due}
3. 買主は、売主本人の名義の口座へ振り込み、支払ったことが分かる控えを売主に渡します。

第6条（手付金）
${Number(f.deposit) > 0
    ? `1. 買主は、必要書類を確認したあと、手付金として ${yen(f.deposit)} を支払います。手付金は売買代金の一部の前払いで、最終の支払いから差し引きます。
2. 代金を調整した場合は、調整後の代金から手付金を差し引いて精算します。
3. 本契約が解除された場合、売主は受け取った手付金を買主に返します。売主が買主に支払うお金、または買主が売主に支払うお金が別にあるときは、差し引きして精算できます。`
    : '本契約では、手付金の支払いはありません。'}

第7条（引渡し）
売主は、次のとおり本車両を買主（買主が指定する陸送業者を含みます）に引き渡します：${f.handover}

第8条（現車確認と、申告と違った場合）
1. 買主は、本車両の到着後すみやかに現車確認を行い、写真などで記録します。
2. 申告と違う点が軽いものであるときは、買主は根拠を示して代金の調整を申し出ることができ、売主が同意した場合に代金を変更します。
3. 申告と違う点が重大なとき（修復歴・水没歴・走行距離計の改ざん・車台番号の相違・所有権留保や差押えなど）は、買主は本契約を解除して本車両を返すことができます。売主が同意したときは、代金を調整して契約を続けることもできます。
4. 前項の解除によって買主に実費がかかったときの負担は、違いが生じた事情をふまえて売主と買主が協議して決めます。売主が分かっていながら事実と違う申告をしたときは、買主は生じた損害の賠償を請求できます。

第9条（必要書類と名義変更）
1. 売主は、名義変更に必要な書類を買主の案内にしたがって提出します。
2. 買主は名義変更の手続きを行い、完了したことを売主に知らせます。

第10条（売主の都合による取りやめ）
1. 契約が成立する前は、いつでも無料で取りやめることができます。
2. 契約が成立したあと、本車両を引き渡す前は、売主は、事務手数料20,000円と、それまでに買主にかかった実費を支払って取りやめることができます。
3. 本車両を引き渡したあと、代金が支払われたあと、または名義変更の手続きを始めたあとは、原則として取りやめることはできません。事情があるときは個別に相談します。

第11条（ローン残債・所有権）
本車両にローンの残債や所有権留保があるときは、売主はその内容を買主に伝え、残債の精算と所有権の解除の方法を、別に合意して決めます。

第12条（売主の確認事項）
売主は、本車両を売る権限があること、申告していない差押え・登録の制限などがないこと、本車両が盗難品でないことを確認します。

第13条（本人確認・個人情報）
買主は、古物営業法その他の法令にもとづいて売主の本人確認と取引の記録を行います。個人情報は、BUYMOのプライバシーポリシーにしたがって取り扱います。

第14条（反社会的勢力の排除）
${ANTISOCIAL}
${has(f.special) ? `\n第15条（個別の取り決め）\n${f.special}\n` : ''}
第${has(f.special) ? 16 : 15}条（そのほか）
1. 本契約は日本法にしたがいます。本契約に定めのないことは、法令とBUYMOの利用規約によるほか、売主と買主が誠実に話し合って決めます。
2. 本契約は、消費者契約法その他の法令で売主に認められている権利を制限しません。

売主
・氏名：${f.seller_name}
・住所：${f.seller_address}
買主
・${OP}　代表 ${OPERATOR.representative}
・住所：${OPERATOR.address}
・古物商許可：${OPERATOR.antiqueDealerLicense}
`,
  hqNotes: ['名義変更に使う譲渡証明書・委任状（実印）と印鑑証明は、これまでどおり紙で受け取ってください。', '事務手数料20,000円が税込か税別かは決まっていないため、文面には税の区分を書いていません。'],
};

const C2C: Template = {
  type: 'c2c_escrow', version: 'c2c-2026-12-22', name: '自動車売買契約書（個人間売買・エスクロー利用）',
  roles: [{ role: 'seller', label: '売主' }, { role: 'buyer', label: '買主' }], operatorIsParty: false,
  fields: [
    { key: 'seller_name', label: '売主（サイトでの表示名）', kind: 'text', required: true },
    { key: 'buyer_name', label: '買主（サイトでの表示名）', kind: 'text', required: true },
    { key: 'car_name', label: '車名・グレード', kind: 'text', required: true },
    { key: 'car_vin', label: '車台番号', kind: 'text' },
    { key: 'car_year', label: '年式', kind: 'text' },
    { key: 'car_mileage', label: '走行距離（掲載）', kind: 'text' },
    { key: 'repair', label: '修復歴（掲載）', kind: 'text' },
    { key: 'listing_url', label: '出品ページ', kind: 'text', required: true },
    { key: 'listing_text', label: '契約した時点の掲載内容', kind: 'long' },
    { key: 'price', label: '車両代金', kind: 'yen', required: true },
    { key: 'escrow_fee', label: 'エスクロー手数料（買主）', kind: 'yen', required: true },
    { key: 'seller_fee', label: 'エスクロー手数料（売主）', kind: 'yen', required: true },
    { key: 'title_fee', label: '名義変更代行', kind: 'yen', required: true },
    { key: 'options', label: '追加オプション', kind: 'long' },
    { key: 'options_total', label: '追加オプションの合計', kind: 'yen', required: true },
    { key: 'escrow_no', label: '取引番号', kind: 'text', required: true },
  ],
  checks: (f) => [
    `車両代金は ${yen(f.price)} です。エスクロー手数料は買主 ${yen(f.escrow_fee)}・売主 ${yen(f.seller_fee)}、名義変更代行 ${yen(f.title_fee)} は買主の負担です。`,
    '中古車の現状での売買です。売主は、知っている傷・不具合・修復歴を正しく伝え、買主は掲載内容と質問で確認します。',
    '代金はBUYMOが預かり、買主の受け取り確認と名義変更の両方が終わったあとに売主へ送金します。',
    '入金のあとに買主の都合で取りやめる場合は実費がかかり、名義変更の手続きや受け渡しのあとは原則として取りやめできません。',
  ],
  render: (f) => `自動車売買契約書（個人間売買・エスクロー利用）

売主 ${f.seller_name} と、買主 ${f.buyer_name} は、BUYMO ダイレクトのエスクローを利用して行う次の自動車（以下「本車両」）の売買について、以下のとおり契約します。売主・買主の氏名は、同意のときに本人が入力したものを、本契約書の同意の記録に残します。

第1条（本車両）
${list(line('車名・グレード', f.car_name), line('車台番号', f.car_vin), line('年式', f.car_year), line('走行距離（掲載）', f.car_mileage), line('修復歴（掲載）', f.repair), line('出品ページ', f.listing_url), line('取引番号', f.escrow_no))}
${has(f.listing_text) ? `契約した時点の掲載内容：\n${f.listing_text}` : ''}

第2条（代金と費用）
・車両代金：${yen(f.price)}
・エスクロー手数料（買主の負担。車両代金とは別）：${yen(f.escrow_fee)}
・エスクロー手数料（売主の負担。送金額から差し引き）：${yen(f.seller_fee)}
・名義変更代行（買主の負担）：${yen(f.title_fee)}
${has(f.options) ? `・追加オプション（買主の負担）：${yen(f.options_total)}\n${f.options}\n` : ''}買主のお支払い（車両代金・手数料・名義変更・オプションの合計）：${yen(Number(f.price) + Number(f.escrow_fee) + Number(f.title_fee) + Number(f.options_total))}
お支払い方法による決済手数料と、クーポンの割引は、この合計に含みません。金額はお支払いの画面に表示します。

第3条（契約の成立）
本契約は、売主と買主の両方が画面で本契約書の全文を確認して同意し、両方の本人確認が済んだ時に成立します。契約書はデータで作成し、双方がマイページで見返せるようにします。

第4条（BUYMOの立場）
売買の当事者は売主と買主です。${OP}は売買の当事者ではなく、代金の預かり、名義変更の代行などの手続きを行います。

第5条（代金の預かりと送金）
1. 買主は、BUYMOの案内にしたがって代金と費用を支払い、BUYMOは車両代金を預かります。
2. BUYMOは、車両の受け渡しの完了（買主の受け取り確認）と、名義変更の完了の両方を確認したあとに、売主へ送金します。どちらか一方だけでは送金しません。

第6条（車両の状態と説明）
1. 本車両は中古車で、現状のまま引き渡します。年数や使用にともなう傷や消耗があります。
2. 売主は、傷・不具合・修復歴・走行距離などを、写真と説明で正確に伝えます。
3. 買主は、受け渡しのときに実車と掲載内容を照らし合わせます。違う点があるときは、受け取り確認をせずに、写真を撮ってすぐにBUYMOへ連絡します。確認が終わるまで、BUYMOは送金を保留できます。
4. 受け取り確認と送金のあとに生じた不具合・故障・消耗は、原則として買主の負担です。ただし、売主が知りながら隠していた不具合・事故歴・修復歴や、走行距離などのうそ、重要な事実を伝えなかったことが確認できたときは、売主が責任を負います。

第7条（名義変更と書類）
1. 名義変更はBUYMOが代行します。売主と買主は、必要な書類の用意・返送・再提出に協力します。
2. 車庫証明は、原則として買主が取得してBUYMOへ送ります。

第8条（取りやめ・返金）
1. 入金の前は、原則として無料で取りやめることができます。相手方やBUYMOに実費が発生しているときは、その負担をお願いすることがあります。
2. 入金のあとに買主の都合で取りやめるときは、決済手数料や手配にかかった実費を差し引いて返金します。
3. 入金のあとに売主の都合で取りやめるときは、買主へ全額を返金します。
4. 名義変更の手続きを始めたあと、または受け渡しが終わったあとは、売主・買主の都合による取りやめは原則としてできません。車両が説明と違うとき、書類に不備があるときは、BUYMOのキャンセルポリシーによります。

第9条（売主の確認事項）
売主は、本車両を売る権限があること、盗難車でないこと、名義変更を妨げる事情があるときは伝えていることを確認します。

第10条（反社会的勢力の排除）
${ANTISOCIAL}

第11条（そのほか）
本契約は日本法にしたがいます。本契約に定めのないことは、BUYMO ダイレクトの利用規約、キャンセルポリシー、クレーム・返品対応ポリシーによります。本契約は、法令で認められている権利を制限しません。
`,
};

const applicant: FieldDef[] = [
  { key: 'company', label: '会社名・屋号', kind: 'text', required: true },
  { key: 'rep', label: '代表者名', kind: 'text', required: true },
  { key: 'address', label: '所在地', kind: 'text', required: true },
  { key: 'antique', label: '古物商許可（公安委員会名と番号）', kind: 'text', required: true },
];
const signBlock = (label: string, f: Fields) => `${label}
・${f.company}　代表 ${f.rep}
・所在地：${f.address}
・古物商許可：${f.antique}
本部
・${OP}　代表 ${OPERATOR.representative}
・住所：${OPERATOR.address}
`;

const LISTING_SHOP: Template = {
  type: 'listing_shop', version: 'listing-2026-12-22', name: 'BUYMO掲載店契約書',
  roles: [{ role: 'shop', label: '掲載店' }], operatorIsParty: true,
  fields: [
    ...applicant,
    { key: 'unit_price', label: '問い合わせ1件の料金（税の区分も書く）', kind: 'text', required: true, hint: '審査のあとに案内した金額を、税込・税別が分かるように入れます' },
    { key: 'billable', label: '課金の対象になる問い合わせ・ならない問い合わせ', kind: 'long', required: true, hint: '決まりがまだないため、合意した内容を入れます' },
    { key: 'billing', label: '請求と支払いの時期・方法', kind: 'text', required: true },
    { key: 'term', label: '契約期間・更新・やめるときの連絡', kind: 'long', required: true },
    { key: 'special', label: '個別の取り決め', kind: 'long' },
  ],
  checks: (f) => [
    `掲載は無料です。お客様からの問い合わせ1件ごとに ${f.unit_price} がかかります。固定費と成約手数料はかかりません。`,
    '料金は、問い合わせのあとに成約したかどうかに関係なくかかります。問い合わせの件数や成約は保証されません。',
    'お客様との売買の当事者は掲載店です。表示・返品・名義変更などの責任は掲載店が負います。',
  ],
  render: (f) => `BUYMO掲載店契約書

${OP}（以下「当社」）と ${f.company}（以下「掲載店」）は、BUYMO ダイレクトへの掲載について、以下のとおり契約します。

第1条（目的）
当社は、掲載店の車両と店舗の情報をBUYMO ダイレクトに掲載し、お客様からの問い合わせを掲載店に取り次ぎます。

第2条（契約の成立）
${formation('掲載店')}

第3条（料金）
1. 登録と掲載は無料です。固定費と、成約に応じた手数料はかかりません。
2. 掲載店は、課金の対象になる問い合わせ1件ごとに、次の料金を支払います：${f.unit_price}
3. 料金は、問い合わせのあとに成約したかどうかに関係なく発生します。
4. 課金の対象になる問い合わせ・ならない問い合わせは次のとおりです。
${f.billable}

第4条（請求と支払い）
${f.billing}

第5条（掲載内容）
掲載店は、車両と店舗の情報を自らの責任で正確に掲載します。うその表示や、売る予定のない車両の掲載はできません。当社は、法令や利用規約に反する掲載の修正を求め、掲載を止めることができます。

第6条（売買の当事者）
お客様との売買契約の当事者は掲載店で、当社は当事者になりません。掲載店は売主として、表示・返品・保証・名義変更など法令上の責任を負います。

第7条（個人情報）
掲載店は、取り次がれたお客様の個人情報を、その問い合わせへの対応と売買のためだけに使い、法令にしたがって管理します。漏えいなどがあったときは、すぐに当社へ報告します。

第8条（件数・成約）
当社は、問い合わせの件数や成約を保証しません。

第9条（契約期間）
${f.term}

第10条（解除）
当事者の一方が本契約に違反し、相当の期間を定めて直すよう求められても直さないときは、相手方は本契約を解除できます。掲載店の古物商許可が取り消され、または効力を失ったときは、当社は直ちに本契約を解除できます。

第11条（反社会的勢力の排除）
${ANTISOCIAL}
${has(f.special) ? `\n第12条（個別の取り決め）\n${f.special}\n` : ''}
第${has(f.special) ? 13 : 12}条（そのほか）
本契約は日本法にしたがいます。本契約に定めのないことは、法令とBUYMO ダイレクトの利用規約によるほか、双方が誠実に話し合って決めます。

${signBlock('掲載店', f)}`,
  hqNotes: ['掲載店の契約は「成約手数料なし」です。いまのシステムは、店舗ごとの手数料率（最初は3%）で販売手数料を自動で記録します。契約を送る前に、その店舗の手数料率を0%にしてください。'],
};

// 加盟時の費用（税込）の合計。以前の joining_fee（税別）とは意味が違うため、項目名を分けて取り違えを防ぐ
const franchiseInitial = (f: Fields) => ['joining_fee_incl', 'training_fee_incl', 'support_fee_incl', 'deposit'].reduce((a, k) => a + (Number(f[k]) || 0), 0);
const exclTax = (v: string) => yen(Math.round((Number(v) || 0) / 1.1));

const FRANCHISE: Template = {
  type: 'franchise', version: 'franchise-2026-12-24', name: 'BUYMO加盟店契約書',
  roles: [{ role: 'franchisee', label: '加盟店' }], operatorIsParty: true,
  fields: [
    ...applicant,
    { key: 'joining_fee_incl', label: '加盟金（税込）', kind: 'yen', required: true },
    { key: 'training_fee_incl', label: '研修費（税込）', kind: 'yen', required: true },
    { key: 'support_fee_incl', label: '開業サポート費（税込）', kind: 'yen', required: true },
    { key: 'deposit', label: '保証金（税込）', kind: 'yen', required: true, hint: '加盟金・研修費・開業サポート費・保証金の合計が、加盟時の合計（税込）です' },
    { key: 'monthly', label: '月額（税別）', kind: 'yen', required: true },
    { key: 'other_fees', label: '出品料・成約手数料など別途の費用', kind: 'long', required: true, hint: '料金表で説明した金額と条件を入れます' },
    { key: 'pay_terms', label: '費用の支払い時期・方法', kind: 'long', required: true },
    { key: 'deposit_return', label: '保証金を返す条件', kind: 'long', required: true, hint: '決まりがまだないため、合意した内容を入れます' },
    { key: 'term', label: '契約期間・更新・中途解約', kind: 'long', required: true },
    { key: 'disclosure', label: '契約前の説明資料を渡した日', kind: 'text', required: true, hint: '費用・研修・支援の内容を説明した資料を渡した日' },
    { key: 'special', label: '個別の取り決め', kind: 'long' },
  ],
  checks: (f) => [
    // 2026-12-24 より前に送った契約書は、本文と同じ旧い書き方（加盟金は税別・joining_fee）で確認してもらう
    !has(f.joining_fee_incl) && has(f.joining_fee)
      ? `加盟金 ${yen(f.joining_fee)}（税別）、保証金 ${yen(f.deposit)}（税込）、月額 ${yen(f.monthly)}（税別）がかかります。`
      : `加盟時に合計 ${yen(franchiseInitial(f))}（税込。加盟金 ${yen(f.joining_fee_incl)}・研修費 ${yen(f.training_fee_incl)}・開業サポート費 ${yen(f.support_fee_incl)}・保証金 ${yen(f.deposit)}）、月額 ${yen(f.monthly)}（税別）がかかります。`,
    '出品料・成約手数料などは、別途かかります。',
    '加盟店は独立した事業者です。案件の件数・売上・利益は保証されません。',
    `契約の前に、費用と支援の内容の説明資料を受け取りました（${f.disclosure}）。`,
  ],
  render: (f) => `BUYMO加盟店契約書

${OP}（以下「本部」）と ${f.company}（以下「加盟店」）は、BUYMOの名称を用いた自動車の買取・販売の事業について、以下のとおり契約します。

第1条（目的）
本部は、BUYMOの名称の使用、研修、システム、買取案件の配分などの支援を行い、加盟店は本契約にしたがって事業を行い、費用を支払います。

第2条（契約の成立）
${formation('加盟店')}
加盟店は、契約の前に、費用と支援の内容の説明資料を受け取りました：${f.disclosure}

第3条（加盟店の立場）
加盟店は独立した事業者で、自分の名義と計算で事業を行い、古物営業法などの法令を守ります。加盟店がお客様と結ぶ契約の当事者は加盟店です。

第4条（費用）
・加盟金：${yen(f.joining_fee_incl)}（税込。税別 ${exclTax(f.joining_fee_incl)}）
・研修費：${yen(f.training_fee_incl)}（税込。税別 ${exclTax(f.training_fee_incl)}）
・開業サポート費：${yen(f.support_fee_incl)}（税込）
・保証金：${yen(f.deposit)}（税込）
・加盟時の合計：${yen(franchiseInitial(f))}（税込。上の4つの合計）
・月額：${yen(f.monthly)}（税別。消費税10%を加えた額 ${yen(Math.round(Number(f.monthly) * 1.1))}）
・別途かかる費用：
${f.other_fees}

第5条（支払い）
${f.pay_terms}

第6条（保証金）
保証金を返す条件は次のとおりです。
${f.deposit_return}

第7条（名称の使用）
加盟店は、契約期間中、本部の基準にしたがってBUYMOの名称と標章を使うことができます。契約が終わったあとは使用をやめます。

第8条（研修・案件）
本部は、研修とシステムを提供し、買取案件を配分します。本部は、案件の件数・成約・売上・利益を保証しません。

第9条（基準と個人情報）
加盟店は、査定・接客・書類・個人情報について本部の基準を守ります。配分された案件の個人情報は、その案件の対応のためだけに使い、漏えいなどがあったときはすぐに本部へ報告します。

第10条（契約期間）
${f.term}

第11条（解除）
当事者の一方が本契約に違反し、相当の期間を定めて直すよう求められても直さないときは、相手方は本契約を解除できます。加盟店の古物商許可が取り消され、または効力を失ったときは、本部は直ちに本契約を解除できます。

第12条（反社会的勢力の排除）
${ANTISOCIAL}
${has(f.special) ? `\n第13条（個別の取り決め）\n${f.special}\n` : ''}
第${has(f.special) ? 14 : 13}条（そのほか）
本契約は日本法にしたがいます。本契約に定めのないことは、法令によるほか、双方が誠実に話し合って決めます。

${signBlock('加盟店', f)}`,
  hqNotes: ['フランチャイズ契約は、契約前の書面での説明が法律で必要になる場合があります。加盟店に渡す説明資料と契約書は、弁護士の確認を受けてから使ってください。'],
};

export const TEMPLATES: Record<ContractType, Template> = { kaitori: KAITORI, c2c_escrow: C2C, listing_shop: LISTING_SHOP, franchise: FRANCHISE };
export const CONTRACT_TYPES = Object.keys(TEMPLATES) as ContractType[];
export const isContractType = (v: unknown): v is ContractType => typeof v === 'string' && v in TEMPLATES;

export type ContractStatus = 'draft' | 'sent' | 'agreed' | 'completed' | 'cancelled';
export const STATUS_LABEL: Record<ContractStatus, string> = { draft: '作成（未送付）', sent: '送付済み（同意待ち）', agreed: '同意済み', completed: '完了', cancelled: '取消' };
export const NEXT_STATUS: Record<ContractStatus, ContractStatus[]> = { draft: ['sent', 'cancelled'], sent: ['agreed', 'cancelled'], agreed: ['completed', 'cancelled'], completed: ['cancelled'], cancelled: [] };

export const TEST_MARK = '【導線テスト】';

/** 入力をそろえる。知らない項目は捨て、金額は数字だけにする。 */
export function cleanFields(type: ContractType, raw: Record<string, unknown>): Fields {
  const out: Fields = {};
  for (const d of TEMPLATES[type].fields) {
    let v = String(raw[d.key] ?? '').normalize('NFC').trim().slice(0, d.kind === 'long' ? 4000 : 300);
    if (d.kind === 'yen') v = v.normalize('NFKC').replace(/[,円\s¥]/g, '');
    if (d.kind !== 'long') v = v.replace(/\s+/g, ' ');
    out[d.key] = v;
  }
  return out;
}

/** 送付できない理由（なければ空）。 */
export function fieldProblems(type: ContractType, f: Fields): string[] {
  const out: string[] = [];
  for (const d of TEMPLATES[type].fields) {
    if (d.required && !has(f[d.key])) out.push(`「${d.label}」が未入力です`);
    else if (d.kind === 'yen' && has(f[d.key]) && !/^\d{1,10}$/.test(f[d.key])) out.push(`「${d.label}」は数字で入れてください`);
  }
  if (type === 'kaitori' && /^\d+$/.test(f.price)) {
    if (Number(f.price) <= 0) out.push('売買代金を入れてください');
    else if (Number(f.deposit) > Math.floor(Number(f.price) / 2)) out.push('手付金は、売買代金の半分までです');
  }
  return out;
}

export function renderContract(type: ContractType, f: Fields, isTest: boolean): { title: string; body: string } {
  const t = TEMPLATES[type];
  const body = t.render(f).replace(/\n{3,}/g, '\n\n');
  return {
    title: `${isTest ? TEST_MARK : ''}${t.name}`,
    body: isTest ? `${TEST_MARK}これは動作を確かめるためのテスト契約です。実際の契約ではなく、効力はありません。\n\n${body}` : body,
  };
}
