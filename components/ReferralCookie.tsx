'use client';

// 紹介リンク（/r/コード）を開いた人に、紹介コードを30日間おぼえておく。
import { useEffect } from 'react';
import { REF_COOKIE, REF_COOKIE_DAYS } from '@/lib/referral';

export function ReferralCookie({ code }: { code: string }) {
  useEffect(() => {
    // 先に別の紹介リンクで来ていたら上書きしない（最初の紹介者を優先）
    if (document.cookie.split('; ').some((c) => c.startsWith(`${REF_COOKIE}=`) && c.length > REF_COOKIE.length + 1)) return;
    document.cookie = `${REF_COOKIE}=${encodeURIComponent(code)}; path=/; max-age=${REF_COOKIE_DAYS * 86400}; samesite=lax`;
    fetch('/api/referral/claim', { method: 'POST' }).catch(() => {});
  }, [code]);
  return null;
}
