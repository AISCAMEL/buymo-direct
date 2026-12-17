// パターン別の運用フロー（マニュアル）。法務最終確認前の案。
// 画面（/mock/ops/flows）と docs/legal/09-flows.md が参照する。
// actor：お客様（売る人）・購入者・売主（個人）・BUYMO（担当者）・掲載店・加盟店・システム・AI電話（自動音声。判断・交渉はしない。lib/ops/ai-call.ts）

export type Actor = 'customer' | 'buyer' | 'seller' | 'buymo' | 'shop' | 'franchise' | 'system' | 'transport' | 'ai';
export const ACTOR_LABEL: Record<Actor, string> = {
  customer: 'お客様', buyer: '購入者', seller: '売主', buymo: 'BUYMO担当', shop: '掲載店', franchise: '加盟店', system: 'システム', transport: '陸送業者', ai: 'AI電話',
};

export type FlowStep = {
  actor: Actor;
  do: string;
  /** マイページに出す文言（お客様・購入者・売主から見たもの） */
  shows?: string;
  /** 送る通知 */
  notify?: string;
  /** お金の動き */
  money?: string;
};

export type Flow = {
  key: string;
  title: string;
  who: string;
  summary: string;
  steps: FlowStep[];
  rules: string[];
  /** 関連する契約文書 */
  docs: string[];
};

export const FLOWS: Flow[] = [
  {
    key: 'kaitori', title: 'BUYMO買取', who: 'お客様 → BUYMO（買主）',
    summary: '見ずに買う前提。契約時は払わず、書類→到着・現車確認→名義変更の確認後に入金。',
    steps: [
      { actor: 'customer', do: '査定申込（フォーム・チャット・LINE・電話）', shows: '受付しました。担当者からご連絡します', notify: '受付メール／LINE' },
      { actor: 'buymo', do: '査定額を提示（申告どおりが前提と明示）', shows: '査定額のご提示（有効期限つき）', notify: '提示メール' },
      { actor: 'customer', do: '電子契約で同意（重要事項を個別に確認）', shows: '契約が成立しました。次は書類のご提出です', notify: '契約書PDF' },
      { actor: 'customer', do: '必要書類をアップロード／郵送', shows: '書類ごとに 受領・確認中・不足', notify: '不足があれば2日ごとにリマインド' },
      { actor: 'ai', do: '書類不足・引取日時の確認電話（冒頭でAIと明示・録音の同意・本人確認）', shows: 'AIから確認電話予定：日時・用件／通話後は要約', notify: '前日にLINE・メールで予告' },
      { actor: 'buymo', do: '書類を照合（名義・住所・印影・残債）', money: '手付金を選んだ場合のみ。上限は代金の半分、通常はそれより低い額' },
      { actor: 'buymo', do: '引取日時を確定・陸送を手配', shows: '引取予定：日時／前日に業者から電話', notify: '前日リマインド' },
      { actor: 'transport', do: '引取（引渡し確認：走行距離・鍵・付属品・写真）', shows: '車両をお預かりしました' },
      { actor: 'buymo', do: '到着後3営業日以内に現車確認（チェックリスト）', shows: '現車確認：問題なし／ご確認が必要な点あり' },
      { actor: 'buymo', do: '名義変更', shows: '名義変更：書類提出→手続き中→完了', notify: '完了時に新しい車検証の写し' },
      { actor: 'buymo', do: '完了確認から3営業日以内に振込', shows: 'お振込み予定日→お振込みしました（控え）', money: '残金（手付金・残債を差し引き）', notify: '振込控えPDF' },
      { actor: 'system', do: '完了・口コミのお願い（完了の翌日）', shows: 'お取引が完了しました', notify: '口コミ依頼（任意）' },
    ],
    rules: ['キャンセル：契約前は無料／契約後・引渡し前は事務手数料20,000円＋実費／引渡し後は原則不可', '申告相違は到着から3営業日以内に通知（重大・隠れたものは3か月）', '名義変更・最終入金の後に一方的な減額はしない', 'AI電話：査定の確認・引取日時・書類不足・名義変更と入金の進み具合はAI。金額の確定・申告相違・キャンセル交渉は担当者（12-ai-calls）'],
    docs: ['01-kaitori', '12-ai-calls'],
  },
  {
    key: 'c2c', title: '個人出品 → 個人購入', who: '売主（個人） → 購入者（個人）／BUYMOは場とエスクロー',
    summary: '代金はBUYMOが預かり、受取確認と名義変更の完了後に売主へ送金。',
    steps: [
      { actor: 'seller', do: '出品（写真・申告・本人確認）', shows: '出品中／閲覧数・問い合わせ数' },
      { actor: 'buyer', do: '購入手続き（売買条件に同意）', shows: '購入が確定しました', notify: '双方に通知' },
      { actor: 'buyer', do: '代金を支払う（振込・カード）', money: 'BUYMOが預かる（売主には未払い）', shows: '入金を確認しました（お預かり中）' },
      { actor: 'seller', do: '名義変更書類を提出', shows: '書類：受領・不足' },
      { actor: 'ai', do: '売る側：写真不足・希望価格の確認・問い合わせ通知・引渡し調整／買う側：車両確認・見学と引渡しの調整・書類案内', shows: 'AIから確認電話予定', notify: '前日にLINE・メールで予告' },
      { actor: 'buymo', do: '陸送を手配（または手渡し日を調整）', shows: '引渡し予定：日時', notify: '前日リマインド' },
      { actor: 'buyer', do: '到着後3日以内に受取確認 or 相違の申立て', shows: '受取確認をお願いします（期限：日付）' },
      { actor: 'buymo', do: '名義変更（代行）', shows: '名義変更：手続き中→完了' },
      { actor: 'buymo', do: '売主へ送金（手数料を差し引き）', money: '預かり金→売主', shows: '売主：お振込み予定日→完了' },
      { actor: 'system', do: '双方に口コミのお願い', notify: '口コミ依頼' },
    ],
    rules: ['申立てがあれば預かり金を凍結し紛争へ', '名義変更は引渡しから15日以内が目安（期限アラート）', '個人間売買はクーリング・オフ対象外', 'AI電話：価格交渉の最終判断・トラブル（売る側）、状態相違・返金相談（買う側）は担当者。状態相違の申し出があれば受取確認の期限を止めて担当者へ（12-ai-calls）'],
    docs: ['02-direct', '12-ai-calls'],
  },
  {
    key: 'c2b', title: '個人出品 → 業者購入', who: '売主（個人） → 掲載店・加盟店（購入者）',
    summary: '業者が買い受けるため、業者側に古物営業法の相手方確認。BUYMOは本人確認結果の共有を支援。',
    steps: [
      { actor: 'seller', do: '出品（本人確認済み）' },
      { actor: 'shop', do: '購入手続き（業者として）', shows: '業者が購入を希望しています' },
      { actor: 'shop', do: '相手方確認（BUYMOの本人確認結果＋業者の確認）', notify: '確認結果の共有に売主の同意' },
      { actor: 'shop', do: '代金を支払う', money: 'BUYMOが預かる' },
      { actor: 'shop', do: '引取・現車確認（3日以内）', shows: '現車確認中' },
      { actor: 'shop', do: '名義変更（業者が実施）', shows: '名義変更の進み具合を業者が更新' },
      { actor: 'buymo', do: '売主へ送金', money: '預かり金→売主' },
    ],
    rules: ['業者の購入でも、相違の扱いは個人間売買条件と同じ', '業者の名義変更の遅れは業者の評価に反映'],
    docs: ['02-direct', '07-legal-checklist'],
  },
  {
    key: 'listing', title: '掲載店の販売', who: '掲載店（売主） → 購入者',
    summary: '売主は掲載店。BUYMOは場の提供と問い合わせの取次ぎ。掲載は無料で、問い合わせが届いた分だけ課金（成果課金・単価は審査後に個別案内）。',
    steps: [
      { actor: 'shop', do: '①無料登録（料金なし）' },
      { actor: 'buymo', do: '②審査（料金なし）' },
      { actor: 'shop', do: '③料金表に電子契約で同意（単価は審査後に個別案内）' },
      { actor: 'buymo', do: '④掲載開始（掲載は無料）' },
      { actor: 'buyer', do: '⑤問い合わせ（フォーム・チャット）', notify: '掲載店へ転送', shows: '問い合わせを送りました。掲載店から連絡があります', money: 'ここから問い合わせごとの成果課金' },
      { actor: 'shop', do: '1営業日以内に初回連絡', shows: '掲載店から連絡予定' },
      { actor: 'ai', do: '未返信の問い合わせ・課金明細・掲載期限・在庫更新のリマインド（金額は読み上げない）', notify: '前日に管理画面・メールで予告' },
      { actor: 'buyer', do: '来店・見積り・契約（掲載店の販売条件）' },
      { actor: 'shop', do: '代金の受領（掲載店へ直接／BUYMOエスクローを選べる案）' },
      { actor: 'shop', do: '納車・名義変更', shows: '掲載店が進み具合を更新' },
      { actor: 'system', do: '問い合わせの課金判定（重複・無効は除外、申立て7日）', money: '有効な問い合わせ1件ごとに課金（成約の有無・成約額には連動しない）' },
      { actor: 'buymo', do: '月末締めで請求（問い合わせの明細つき）', notify: '掲載店へ請求書' },
      { actor: 'system', do: '購入者に口コミのお願い（掲載店の店舗ページへ）' },
    ],
    rules: ['売主として法令上の責任は掲載店', '特商法表記・返品特約は掲載店ページに表示', '確定方針 C 段階型（2026-12-17）：無料登録→審査→料金表に同意→問い合わせごとの成果課金。掲載店の段階に固定費はない', '料金は問い合わせごとの成果課金に統一（2026-12-17決定）。成約手数料はかけない', '加盟店への切替は任意。切替契約の時点で初めて固定費（額は未確定）', '単価は募集ページに出さず、審査後に個別案内', '課金処理・請求の実装は影響範囲の確認後（現在は未実装）', 'AI電話：課金の申立て・未払い・解約は本部担当者へ引き継ぐ（12-ai-calls）'],
    docs: ['03-listing-shop', '02-direct', '12-ai-calls'],
  },
  {
    key: 'franchise', title: '加盟店の販売', who: '加盟店（売主） → 購入者',
    summary: '売主は加盟店。BUYMO本部の品質基準（書類・保証・接客）に沿う。',
    steps: [
      { actor: 'ai', do: '（審査中）書類不足・古物商許可証の確認・代表者と店舗情報の聞き取り・審査の進み具合・研修日程・資料送付の案内', shows: '審査中／不足書類／AIから確認電話予定／SVへ相談／本部へ切り替え' },
      { actor: 'buymo', do: '（審査中）加盟の可否・条件・費用の説明・否決の理由は本部担当者が伝える（AIはしない）' },
      { actor: 'franchise', do: '（前提）掲載店から切替契約→研修修了→営業開始', money: '切替契約の時点で初めて固定費（額は未確定）' },
      { actor: 'ai', do: '案件配分のお知らせ・対応可否の確認・期限リマインド・明細の案内・研修資料・SV面談の日程', shows: 'AIから確認電話予定／受ける・受けないを案件に反映', notify: '急ぎの配分はその場で電話（営業時間内）' },
      { actor: 'buyer', do: '問い合わせ・購入' },
      { actor: 'franchise', do: 'BUYMO基準の売買条件で契約（電子）' },
      { actor: 'franchise', do: '代金の受領（BUYMOエスクローを推奨）' },
      { actor: 'franchise', do: '納車・名義変更（進み具合を更新）', shows: '名義変更の進み具合' },
      { actor: 'buymo', do: '基準違反・遅延の監視（期限アラート）' },
      { actor: 'system', do: '口コミのお願い（加盟店ページ＋Googleビジネスプロフィール）' },
    ],
    rules: ['加盟店は独立した事業者で、売買の当事者', '本部は基準・研修・システムを提供', '確定方針 C 段階型：掲載店から切り替えた時点で初めて固定費（加盟金・保証金・月額・手数料は設けるかも含め未確定）', '営業開始の日に問い合わせごとの料金を止める（二重課金しない）', 'AI電話：条件交渉・保証金と月額の説明・未払い督促の最終対応・クレーム・解約相談は本部担当者、案件の進め方はSVへ引き継ぐ（12-ai-calls）'],
    docs: ['04-franchise', '02-direct', '12-ai-calls'],
  },
  {
    key: 'guarantee', title: '買取保証', who: 'お客様 → Direct出品 → 売れなければBUYMOが買取',
    summary: 'まずDirectで売り、期限までに売れなければ保証額でBUYMOが買い取る。',
    steps: [
      { actor: 'customer', do: '査定→「保証つきでDirect出品」を選ぶ', shows: '保証額・保証期限' },
      { actor: 'customer', do: '保証の条件に同意（電子）', notify: '条件の控え' },
      { actor: 'system', do: 'Direct出品（価格推移・閲覧数を表示）' },
      { actor: 'system', do: '期限の7日前に通知（値下げ・継続・保証で売るの選択）' },
      { actor: 'buymo', do: '期限で売れなければ保証額で買取（買取フローの契約以降へ）', shows: 'BUYMOの買取に切り替わりました' },
    ],
    rules: ['保証の対象外（残債・申告相違等）は保証の条件に明記', '保証額は現車確認の結果で相違があれば買取と同じ扱い'],
    docs: ['01-kaitori', '02-direct'],
  },
  {
    key: 'unsold', title: '売れなかった場合', who: 'Direct出品（保証なし）',
    summary: '期限で自動終了しない。選択肢を出して選んでもらう。',
    steps: [
      { actor: 'system', do: '出品から30日・閲覧が少ない等で通知', shows: '価格の見直し・写真の追加・買取への切替のご提案' },
      { actor: 'seller', do: '値下げ／写真追加／BUYMO買取に切替／出品を終了' },
      { actor: 'buymo', do: '買取に切り替える場合は査定（現車の状態を前提）' },
    ],
    rules: ['出品の終了は無料', '買取への切替は査定額の有効期限内'],
    docs: ['02-direct'],
  },
  {
    key: 'cancel', title: 'キャンセル', who: '全パターン',
    summary: '時点で扱いが変わる。手数料・実費は根拠を示し、返金は期日を表示。',
    steps: [
      { actor: 'customer', do: 'マイページから取消しの申出（理由を選ぶ）' },
      { actor: 'system', do: '時点に応じた費用を自動計算して表示（買取：契約後・引渡し前は20,000円＋実費）', shows: 'キャンセルの費用と返金予定日' },
      { actor: 'buymo', do: '実費の根拠（領収書）を添付して確定' },
      { actor: 'system', do: '返金・相殺の実行と控え', money: '返金（5〜10営業日）／相殺' },
    ],
    rules: ['契約前は無料', '買取：引渡し後・支払い後・名義変更開始後は原則不可（個別相談）', 'Direct：入金後〜引渡し前は購入者都合なら実費、売主都合なら全額返金'],
    docs: ['01-kaitori', '02-direct'],
  },
  {
    key: 'mismatch', title: '申告相違', who: '買取・Direct',
    summary: '軽微→価格調整、重大→解除・返車・実費、故意→損害賠償。期限内に写真つきで通知。',
    steps: [
      { actor: 'buymo', do: '現車確認で相違を記録（写真・動画）' },
      { actor: 'buymo', do: '当日〜翌営業日にお客様へ連絡（内容・写真・調整額 or 解除の提案）', shows: 'ご確認が必要な点があります（回答期限）', notify: '電話＋マイページ' },
      { actor: 'customer', do: '3営業日以内に回答（同意／不同意）' },
      { actor: 'system', do: '同意→調整の合意書（電子）／不同意→解除・返車の手配' },
    ],
    rules: ['名義変更は回答まで止める', '期限を過ぎた相違の主張はしない（重大・隠れたものを除く）'],
    docs: ['01-kaitori', '02-direct'],
  },
  {
    key: 'docs_missing', title: '書類不備', who: '買取・Direct',
    summary: '不足を具体的に出し、2日ごとにリマインド。3回で担当者が電話。',
    steps: [
      { actor: 'system', do: '書類ごとに不足を表示（何が・なぜ・取り方）', shows: '足りない書類があります' },
      { actor: 'system', do: '2日ごとにリマインド（最大3回）', notify: 'メール・LINE' },
      { actor: 'buymo', do: '3回で揃わなければ電話' },
      { actor: 'buymo', do: '名義変更できない不備が解消しない場合は解除を相談' },
    ],
    rules: ['不備の補正期限：通知から7日（契約書）'],
    docs: ['01-kaitori'],
  },
  {
    key: 'title_delay', title: '名義変更の遅れ', who: '買取・Direct',
    summary: '目安を超えたら理由と見込みを表示。Directは15日の期限アラート。',
    steps: [
      { actor: 'system', do: '目安（買取：到着から10営業日、Direct：引渡しから15日）の3日前にアラート', notify: '担当者・業者' },
      { actor: 'buymo', do: '理由（書類・陸運局・残債解除待ち）と見込み日を入力', shows: '名義変更が遅れています（理由・見込み）' },
      { actor: 'buymo', do: 'BUYMOの事情で30日超→残金の一部先払いを相談' },
    ],
    rules: ['遅れの理由は必ずお客様に表示する'],
    docs: ['01-kaitori', '02-direct'],
  },
  {
    key: 'payment_delay', title: '入金の遅れ', who: '買取（BUYMOが払う）・Direct（購入者が払う）',
    summary: '期日を過ぎたら当日中に理由と新しい予定日。BUYMOの遅れは遅延損害金。',
    steps: [
      { actor: 'system', do: '入金期日の当日に未入金を検知', notify: '経理・担当者' },
      { actor: 'buymo', do: '買取：当日中に理由と新しい予定日を連絡', shows: 'お振込みが遅れています（新しい予定日）' },
      { actor: 'buyer', do: 'Direct：購入者の入金が期日から3日遅れ→催促→7日で取引の取消しを選べる' },
    ],
    rules: ['買取の遅延損害金：年3%（法定利率）の案', '振込控えは必ず出す'],
    docs: ['01-kaitori', '02-direct'],
  },
];

export const flowByKey = (k: string) => FLOWS.find((f) => f.key === k) ?? null;
