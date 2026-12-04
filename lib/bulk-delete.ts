// まとめて削除できる一覧（本部の管理画面）。ここに無いテーブルは消せない。
export const BULK_TABLES: Record<string, { table: string; path: string; label: string }> = {
  contact: { table: 'contact_messages', path: '/admin/contact', label: 'お問い合わせ' },
  listings: { table: 'listings', path: '/admin/listings', label: '出品' },
  franchise: { table: 'franchise_applications', path: '/admin/franchise', label: '加盟申込' },
  reports: { table: 'reports', path: '/admin/reports', label: '通報' },
  transport: { table: 'transport_requests', path: '/admin/transport', label: '陸送申込' },
  loans: { table: 'loan_applications', path: '/admin/loans', label: 'ローン申込' },
  valuations: { table: 'valuations', path: '/admin/valuations', label: '査定履歴' },
  announcements: { table: 'announcements', path: '/admin/announcements', label: 'お知らせ' },
  community: { table: 'community_posts', path: '/admin/community', label: '投稿' },
  appraisals: { table: 'appraisal_requests', path: '/admin/appraisals', label: '査定依頼' },
  haisha: { table: 'haisha_requests', path: '/admin/haisha', label: '廃車買取の申込' },
  buyback: { table: 'buyback_requests', path: '/admin/buyback', label: '買取保証の申請' },
  dealerSupport: { table: 'dealer_support_requests', path: '/admin/dealer-support', label: '加盟店サポートの依頼' },
  referrals: { table: 'referrals', path: '/admin/referrals', label: '紹介' },
};

export const BULK_MSG: Record<string, string> = {
  confirm: '確認の欄に「削除する」と入力してください。',
  none: '削除するものを選んでください。',
};
