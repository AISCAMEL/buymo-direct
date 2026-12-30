'use client';

import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { trimLeadingZeros } from '@/lib/number-input';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue' | 'onChange'> & {
  value: number;
  /** 入力のたびに数値を返す。空欄のあいだは 0 */
  onChange: (v: number) => void;
};

/**
 * 数値を画面側で持つ入力欄。全部消したら空欄のままにし（0 を勝手に入れない）、先頭に残った 0 は取りのぞく。
 * 金額・年式・走行距離など、カンマや全角数字も受けたい欄は YenInput を使う。
 */
export function NumberInput({ value, onChange, ...rest }: Props) {
  const [text, setText] = useState(String(value));
  const ref = useRef<HTMLInputElement>(null);
  // 入力以外で値が変わったときに表示を合わせる（入力中の欄は書き換えない）
  useEffect(() => {
    if (document.activeElement !== ref.current) setText(String(value));
  }, [value]);
  return (
    <input
      {...rest}
      ref={ref}
      type="number"
      value={text}
      onChange={(e) => {
        const next = trimLeadingZeros(e.target.value);
        setText(next);
        onChange(Number(next));
      }}
      onBlur={(e) => {
        rest.onBlur?.(e);
        if (e.target.value === '') setText(String(value));
      }}
    />
  );
}
