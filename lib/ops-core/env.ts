/** 本番で使えるか：本番環境（VERCEL_ENV=production）だけ。Preview は本番DBを共有しているため書き込まない */
export function liveAllowed(env = process.env): boolean {
  return env.VERCEL_ENV === 'production' || env.OPS_LIVE_LOCAL === 'on';
}
