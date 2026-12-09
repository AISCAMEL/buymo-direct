import { Phone } from 'lucide-react';
import { PHONE_DISPLAY, PHONE_TEL, PHONE_HOURS } from '@/lib/contact';

// タップで発信できる「電話で相談する」ボタン。
//   variant: solid（塗り）／outline（白地に枠）／onDark（濃い背景の上）
//   showNumber: 番号を2行目に出す（パソコンでは番号を見て電話できるように）
export function PhoneButton({
  variant = 'outline',
  label = '電話で相談する',
  showNumber = true,
  className = '',
}: {
  variant?: 'solid' | 'outline' | 'onDark';
  label?: string;
  showNumber?: boolean;
  className?: string;
}) {
  const tone = {
    solid: 'bg-navy-600 text-white hover:bg-navy-700',
    outline: 'border-2 border-navy-200 bg-white text-navy-800 hover:bg-navy-50',
    onDark: 'border-2 border-white/70 bg-white/10 text-white hover:bg-white/20',
  }[variant];
  const sub = variant === 'outline' ? 'text-slate-500' : 'text-white/80';
  return (
    <a
      href={PHONE_TEL}
      className={`inline-flex items-center justify-center gap-2.5 rounded-2xl px-5 py-3 text-center font-black transition ${tone} ${className}`}
      aria-label={`${label}（${PHONE_DISPLAY}・${PHONE_HOURS}）`}
    >
      <Phone className="h-5 w-5 shrink-0" />
      <span className="flex flex-col leading-tight">
        <span className="text-base">{label}</span>
        {showNumber && (
          <span className={`text-xs font-bold tabular-nums ${sub}`}>
            {PHONE_DISPLAY}・{PHONE_HOURS}
          </span>
        )}
      </span>
    </a>
  );
}
