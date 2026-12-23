/** 車のイラストアイコン（文字なし・白背景）。幅は className で指定し、親からはみ出さない。 */
export function CarIcon({ alt, className = '' }: { alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/images/buymo/car-icon.webp" alt={alt} width={720} height={274} className={`h-auto max-w-full ${className}`} />
  );
}
