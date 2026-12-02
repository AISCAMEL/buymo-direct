'use client';

// 紹介リンクから来た人がログインしたら、紹介として記録する（画面には何も出さない）。
import { useEffect } from 'react';
import { REF_COOKIE } from '@/lib/referral';

export function ReferralClaim() {
  useEffect(() => {
    if (!document.cookie.split('; ').some((c) => c.startsWith(`${REF_COOKIE}=`) && c.length > REF_COOKIE.length + 1)) return;
    fetch('/api/referral/claim', { method: 'POST' }).catch(() => {});
  }, []);
  return null;
}
