// 撮影フローの見本イラスト（カットごとの撮り方を線画で示す）。画像ファイルを使わないので軽い。

import type { ReactElement } from 'react';

const common = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 3,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function Frame() {
  // 画面の四隅の枠（「この範囲に収める」目安）
  return (
    <g stroke="currentColor" strokeWidth={3} fill="none" opacity={0.35} strokeLinecap="round">
      <path d="M8 26V8h18M234 8h18v18M252 134v18h-18M26 152H8v-18" />
    </g>
  );
}

function SideCar({ mirror = false }: { mirror?: boolean }) {
  return (
    <g transform={mirror ? 'translate(260 0) scale(-1 1)' : undefined} {...common}>
      <path d="M30 112h14m44 0h82m44 0h16a6 6 0 0 0 6-6V96c0-8-6-12-14-14l-30-6-30-24c-4-3-9-5-14-5H92c-6 0-11 2-15 6L56 74l-22 4c-6 1-10 6-10 12v16a6 6 0 0 0 6 6Z" />
      <path d="M84 76l14-18c2-2 4-3 7-3h21v21Z M134 55h11c4 0 7 1 10 3l20 18h-41Z" />
      <circle cx="66" cy="112" r="16" />
      <circle cx="192" cy="112" r="16" />
      <path d="M42 86h8" />
    </g>
  );
}

const ART: Record<string, ReactElement> = {
  'フロント（正面）': (
    <g {...common}>
      <path d="M62 118V92l14-34c2-5 7-8 12-8h84c5 0 10 3 12 8l14 34v26Z" />
      <path d="M80 86l10-24h80l10 24Z" />
      <rect x="66" y="96" width="30" height="10" rx="4" />
      <rect x="164" y="96" width="30" height="10" rx="4" />
      <path d="M108 98h44M108 106h44" />
      <path d="M68 118v14h20v-14M172 118v14h20v-14" />
      <path d="M54 84h8M198 84h8" />
    </g>
  ),
  'リア（背面）': (
    <g {...common}>
      <path d="M62 118V92l14-34c2-5 7-8 12-8h84c5 0 10 3 12 8l14 34v26Z" />
      <path d="M84 84l8-20h76l8 20Z" />
      <rect x="66" y="94" width="24" height="12" rx="3" />
      <rect x="170" y="94" width="24" height="12" rx="3" />
      <rect x="112" y="98" width="36" height="14" rx="2" />
      <path d="M68 118v14h20v-14M172 118v14h20v-14" />
    </g>
  ),
  '左サイド': <SideCar />,
  '右サイド': <SideCar mirror />,
  '室内（前席）': (
    <g {...common}>
      <path d="M20 60c40-14 180-14 220 0" />
      <path d="M20 60v20M240 60v20" />
      <circle cx="86" cy="96" r="30" />
      <circle cx="86" cy="96" r="8" />
      <path d="M58 92h20M94 92h20M86 104v20" />
      <rect x="140" y="70" width="40" height="22" rx="4" />
      <path d="M196 78h30M196 88h22" />
    </g>
  ),
  '室内（後席）': (
    <g {...common}>
      <path d="M40 120V70c0-10 8-18 18-18h144c10 0 18 8 18 18v50" />
      <path d="M40 120h180" />
      <path d="M58 100h144" />
      <path d="M86 52v-8c0-4 3-7 7-7h14c4 0 7 3 7 7v8M146 52v-8c0-4 3-7 7-7h14c4 0 7 3 7 7v8" />
      <path d="M130 56v44" />
    </g>
  ),
  'メーター': (
    <g {...common}>
      <path d="M60 110a70 70 0 0 1 140 0" />
      <path d="M130 110l36-40" />
      <circle cx="130" cy="110" r="6" />
      <path d="M72 84l8 4M96 58l5 7M130 46v8M164 58l-5 7M188 84l-8 4" />
      <rect x="96" y="120" width="68" height="22" rx="4" />
      <path d="M106 131h48" strokeDasharray="6 4" />
    </g>
  ),
  'エンジンルーム': (
    <g {...common}>
      <path d="M40 124V98l20-10h140l20 10v26Z" />
      <path d="M60 88l30-56h80l30 56" opacity={0.6} />
      <rect x="92" y="96" width="76" height="22" rx="4" />
      <path d="M104 96v-8h16v8M140 96v-8h16v8" />
      <path d="M60 108h20M180 108h20" />
    </g>
  ),
  '傷・気になる箇所': (
    <g {...common}>
      <path d="M20 112h170" opacity={0.6} />
      <path d="M20 100c30-4 60-26 90-30h70" opacity={0.6} />
      <circle cx="176" cy="86" r="34" />
      <path d="M200 110l26 26" strokeWidth={6} />
      <path d="M162 78l10 8-6 6 14 10" />
    </g>
  ),
};

export function PhotoAngleArt({ label, className }: { label: string; className?: string }) {
  return (
    <svg viewBox="0 0 260 160" className={className} aria-hidden="true" focusable="false">
      <Frame />
      {ART[label] ?? <SideCar />}
    </svg>
  );
}
