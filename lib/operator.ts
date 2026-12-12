// 運営者（事業者）情報の一元管理。
// 特商法・会社概要・プライバシー・利用規約など各ページはここを参照する。
// 情報源: BUYMO 公式（合同会社アイズ）確定情報。

export const OPERATOR = {
  /** サービス／ブランド名 */
  serviceName: 'BUYMO ダイレクト',
  brandName: 'BUYMO（バイモ）買取センター',
  /** 運営会社（法人名） */
  companyName: '合同会社アイズ',
  /** 運営会社 所在地 */
  address: '〒979-0204 福島県いわき市四倉町細谷字大町1番',
  /** 店舗名（Googleビジネスプロフィールと同じ表記にそろえる） */
  storeName: 'BUYMO 福島いわき本店',
  /** 所在地の内訳（構造化データ用。address と同じ場所） */
  postalCode: '979-0204',
  addressRegion: '福島県',
  addressLocality: 'いわき市',
  streetAddress: '四倉町細谷字大町1番',
  /** 本店の店長（写真は public/ に置いたパス。名前と写真がそろうと本店ページ・店舗一覧に出る） */
  storeManager: { name: '吉田 一平', photo: '/staff/iwaki-manager.jpg', message: '' } as { name: string; photo: string; message: string },
  /** 代表者 */
  representative: '吉田 一平',
  /** 公開用メールアドレス */
  email: 'kaitori@buymo.me',
  /** 担当直通の電話（Googleビジネスプロフィールに登録した番号。お問い合わせ窓口は lib/contact.ts の 050 番号） */
  phone: '080-6318-3532',
  /** 同じ番号の国際表記（構造化データ用） */
  phoneIntl: '+81-80-6318-3532',
  /**
   * Googleビジネスプロフィール（サービス提供エリア型・住所非公開・いわき市）。
   * オーナー確認が済んだら、プロフィールのURLと「口コミを書いてもらう」リンクを入れる。
   * 入れると、本店ページ・会社概要に口コミの導線が出て、構造化データの sameAs にも入る（空なら何も出ない）。
   */
  googleBusiness: { profileUrl: '', reviewUrl: '' } as { profileUrl: string; reviewUrl: string },
  /** 営業時間 */
  businessHours: '査定はオンラインで24時間・365日受付',
  /** 定休日 */
  closedDays: '年中無休（365日・24時間受付）',
  /** 事業内容 */
  business: '自動車買取・販売業／フランチャイズ事業',
  /** 古物商許可 */
  antiqueDealerLicense: '福島県公安委員会許可 第25121A010859号',
  /** 公開サイトURL */
  url: 'https://buymo.me',
  /** 任意項目（未確定なら空） */
  corporateNumber: '9380003004349',
  invoiceNumber: 'T9380003004349',
  established: '',
} as const;

/** 値がまだプレースホルダーかどうか。 */
export function isPlaceholder(value: string): boolean {
  return value.includes('［') || value.includes('例）') || value.includes('.example') || value === '';
}
