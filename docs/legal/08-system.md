# 08 システム側の不足と実装範囲（法務最終確認前の案）

> 実装はすべて **Preview のモック画面と、本番から呼ばれないロジック（lib/ops/）** までです。DBの変更（マイグレーション）は作っていません（本番のデプロイでマイグレーションが自動で適用されるため、追加の表は下の「DB案」に書くだけにしています）。

## 1. 不足の一覧（画面・状態・通知・台帳・権限・課金・請求・書類・会計・口コミ・監査）

| 分野 | 不足 | 対応（今回） | 次の段階 |
|---|---|---|---|
| 状態（買取） | 契約後の段階（契約→書類→引取→現車確認→名義変更→入金→完了）が無い | 段階の定義と入金の前提（lib/ops/kaitori-contract.ts） | 案件テーブル（DB案A）とBUYMO運営の管理画面 |
| 状態（Direct） | 送金・紛争の記録、受取確認の期限 | フロー定義（lib/ops/flows.ts） | DB案B、紛争の画面 |
| 状態（掲載店・加盟店） | 審査・契約・掲載開始・研修完了・解約 | 文書03・04に定義 | DB案C |
| 画面（お客様） | マイページで契約後の状況が見えない | マイページのモック（/mock/ops/mypage） | 実データにつなぐ |
| 画面（店舗） | 案件・予定・書類・名義変更・入金を一覧する画面が無い | 店舗の画面のモック（/mock/ops/shop） | 同上 |
| 通知 | 買取の承認・完了で何も送られない。書類不足・名義変更遅延・入金予定の通知なし | 通知のタイミングをフローに定義 | 既存の通知の仕組み（メール・LINE・お知らせ）に追加 |
| 台帳 | 古物台帳が無い | 記録項目を文書01に定義 | DB案D・出力画面 |
| 本人確認 | 取引単位の記録が無い | 文書01・05 | DB案D |
| 電子契約 | 無い | 同意記録の形とハッシュ（lib/ops/econtract.ts） | DB案E・同意画面 |
| 書類管理 | 書類ごとの受領・不足、非公開の保管場所 | 必要書類の判定（requiredDocs） | 非公開バケット・DB案A |
| 課金（掲載店） | 問い合わせごとの判定・課金が無い。販売店の車がDirectで売れると成約手数料（売価の価格帯・料率）がかかる作りのまま | 判定ロジック（lib/ops/listing-inquiry.ts）・申立て期限。影響範囲とロールバックは 03 の 7章 | **実装前に影響範囲の確認とご承認が必要** |
| 請求・未払い | 督促・停止の流れが無い | 文書03に段階を定義 | 明細（fee_statements）に延滞の状態 |
| 会計 | 仕入・販売・粗利・未入金・在庫日数が見えない | 集計ロジックと画面・CSV（/mock/ops/accounting） | 在庫・取引テーブルからデータを作る |
| 口コミ | 依頼のタイミング・Google誘導が無い | ルール・文面・Googleリンク（lib/ops/reviews.ts） | 本店のプレイスIDの設定 |
| 権限 | 管理者と一般のみ | 文書に役割案 | BUYMO運営スタッフの役割（査定・書類・名義変更・経理） |
| 監査ログ | 管理操作のみ | — | 契約・書類・入出金・削除の操作を記録 |
| 個人情報 | 査定写真が公開の保管場所 | 指摘のみ | 車検証の写真を非公開に分ける（要対応・判断待ち） |

## 2. 本番に反映してよいもの／判断待ち

| 区分 | もの | 理由 |
|---|---|---|
| 本番に出してよい（法務確認後） | 共通条項（反社排除の拡充・通知・不可抗力）の規約への追加 | 文言の確定が前提 |
| 本番に出してよい（判断後） | 買取キャンセル条件の表示（/cancellation に買取の章） | 決定済みだが、契約書と同時に出すべき |
| 本番に出してよい（技術的に安全） | lib/ops の計算ロジック（画面から使われない限り影響なし） | ただし使う画面が無いので、今は出す意味がない |
| 判断待ち | 掲載店の単価・請求方法、加盟店の費用、各期限の日数 | 未確定（手付金の上限と掲載店の料金の仕組みは2026-12-17に決定） |
| 判断待ち | 電子契約サービス・決済・会計連携の選定 | 費用が発生する |
| 法務確認待ち | 契約書・規約・プライバシーの改訂、マイページの文言 | 07のリスト |

## 3. DB案（**マイグレーションにはしていない**）

すべて「追加のみ」（既存の表・列の削除・型変更なし）。

- **A 買取案件（kaitori_deals）**：id、appraisal_id、customer_id、stage（applied〜closed）、price、price_breakdown（json）、deposit、deposit_paid_at、adjustment、loan_payoff、pickup_at、call_at、arrived_at、inspected_at、title_state、title_eta、title_done_at、payment_scheduled_at、paid_at、receipt_path、cancel_fee、cancelled_at、assigned_shop_id。子表：kaitori_deal_docs（key・state・path（非公開）・note）、kaitori_inspections（チェックリストの結果・写真）、kaitori_discrepancies（key・level・proposal・customer_answer・answered_at）。
- **B Direct**：escrow_payouts（escrow_id・amount・scheduled_at・paid_at）、escrow_disputes に期限・結論の列、transport_requests に escrow_id。
- **C 店舗の段階**：partner_contracts（kind：listing/franchise・stage・contract_version・consent_id・started_at・renewed_at・terminated_at）、listing_inquiries（shop_id・channel・contact_hash・verdict・dispute_state・billed_statement_id）。
- **D 古物台帳**：kobutsu_ledger（deal_id・取引日・品目・車名・型式・車台番号・登録番号・走行距離・相手方の住所氏名職業年齢・確認方法・確認書類の種類）。更新・削除は監査ログ必須。
- **E 電子契約**：contract_documents（kind・version・body・hash・published_at）、contract_consents（ConsentRecord の各項目）。
- **F 会計**：vehicle_ledger（在庫・取引から作るビュー。仕入・経費・販売・入出金日）。
- **G 口コミ**：reviews に target（buymo/shop/franchise）・verified・asked_count・asked_at。

## 4. 今回のファイル

| 種類 | パス |
|---|---|
| 文書 | docs/legal/README.md、00〜10 |
| ロジック | lib/ops/kaitori-contract.ts、flows.ts、case-view.ts、reviews.ts、accounting.ts、econtract.ts、listing-inquiry.ts、legal-docs.ts、md.tsx |
| 画面（Preview） | /mock/ops、/mock/ops/flows、/mock/ops/kaitori、/mock/ops/mypage、/mock/ops/shop、/mock/ops/accounting、/mock/legal、/mock/legal/[文書] |
| 部品 | components/OpsMock.tsx、components/ops/KaitoriSimulator.tsx、components/ops/CsvDownload.tsx |
| テスト | tests/ops-contracts.test.ts |

## 5. 追記（2026-12-17）AI電話（12）

- 画面：`/mock/ops/ai-calls`、立場別マイページの「AIからの確認電話」カード（買取・個人売買の売る側／買う側・掲載店・加盟店審査中・加盟店・SV・本部）。
- データ：`lib/ops/ai-call.ts`（台本・引き継ぎ条件・記録の点検 `checkRecord`・話題の振り分け `routeTopic`。知らない話題は担当者へ）。
- 未実装（判断待ち）：AI電話サービスとの接続、発信の予約、録音の保存、通話記録のテーブル、マイページの「AIからの電話を止める」設定。**DB・外部サービスの契約・課金はしていない。**
- DB案（マイグレーションにはしていない）：`ai_calls`（id・立場・受付番号・用件・予定・発信日時・AIの明示・同意・本人確認・結果・要約・引き継ぎ先と理由・次の対応・録音の有無）、`ai_call_optouts`（利用者・止めた日時）。
