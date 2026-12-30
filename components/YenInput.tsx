'use client';

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { checkYen, formatYenInput, YEN_MAX } from '@/lib/yen';

type Props = {
  /** 送信する項目名。隠し項目に数字だけ（カンマなし）を入れて送る */
  name?: string;
  id?: string;
  /** 画面側で値を持つときに使う（null は空欄） */
  value?: number | null;
  /** 入力のたびに数値を返す。空欄・使えない値のときは null（使えない値なら valid が false） */
  onChange?: (v: number | null, valid: boolean) => void;
  defaultValue?: number | null;
  min?: number;
  max?: number;
  required?: boolean;
  disabled?: boolean;
  unit?: string;
  /** 理由の文言に使う呼び名（年式・走行距離など、金額以外で使うとき） */
  noun?: string;
  /** false ならカンマで区切らない（年式など） */
  grouping?: boolean;
  placeholder?: string;
  className?: string;
  wrapClassName?: string;
  style?: CSSProperties;
  'aria-label'?: string;
};

const ungroup = (s: string) => (/^-?[\d,]+$/.test(s) ? s.replace(/,/g, '') : s);

/**
 * 金額の入力欄。1円単位・カンマ区切りで表示し、カンマ付きの貼り付けや全角数字も受け付ける。
 * 使えない金額は、ブラウザ標準の吹き出しではなく、欄のすぐ下に理由を出して送信を止める。
 */
export function YenInput({
  name, id, value, onChange, defaultValue, min = 0, max = YEN_MAX, required = false, disabled, unit = '円', noun = '金額', grouping = true, placeholder, className = 'input', wrapClassName = '', style, 'aria-label': ariaLabel,
}: Props) {
  const format = (raw: string) => (grouping ? formatYenInput(raw) : ungroup(formatYenInput(raw)));
  const show = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '' : format(String(v)));
  const controlled = value !== undefined;
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const edited = useRef(false);
  const errId = useId();
  const [text, setText] = useState(() => show(controlled ? value : defaultValue));
  const [touched, setTouched] = useState(false);
  const r = checkYen(text, { min, max, required, unit, noun, grouping });
  // 打っている途中でも分かる間違い（文字・上限超え）はすぐ、それ以外（未入力・下限）は入力を終えるか送信したときに出す
  const error = !r.ok && (touched || r.reason === 'format' || r.reason === 'decimal' || r.reason === 'max') ? r.message : null;

  // 「相場を反映」など、入力以外で値が変わったときに表示を合わせる（入力中の欄は書き換えない）
  useEffect(() => {
    if (!controlled || document.activeElement === ref.current) return;
    setText(show(value));
  }, [controlled, value]);

  // 再描画で初期値が変わったとき（AI再査定など）は、まだ触っていない欄だけ新しい初期値にする。入力した内容は消さない
  useEffect(() => {
    if (!controlled && !edited.current) setText(show(defaultValue));
  }, [controlled, defaultValue]);

  // 送信を止める印を付ける（理由は欄の下に出す）
  useEffect(() => {
    ref.current?.setCustomValidity(r.ok ? '' : r.message);
  });

  // カンマが増減しても、カーソルは打っていた場所に残す
  useEffect(() => {
    const el = ref.current;
    if (caret.current == null || !el || document.activeElement !== el) return;
    let pos = 0;
    for (let digits = 0; pos < text.length && digits < caret.current; pos++) if (text[pos] !== ',') digits++;
    caret.current = null;
    el.setSelectionRange(pos, pos);
  }, [text]);

  // フォームを消したとき（reset）は最初の値に戻す
  useEffect(() => {
    const form = ref.current?.form;
    if (!form || controlled) return;
    const onReset = () => { edited.current = false; setText(show(defaultValue)); setTouched(false); };
    form.addEventListener('reset', onReset);
    return () => form.removeEventListener('reset', onReset);
  }, [controlled, defaultValue]);

  function update(raw: string, pos: number | null, composing: boolean) {
    edited.current = true;
    const next = composing ? raw : format(raw);
    caret.current = !composing && next !== raw && pos != null ? formatYenInput(raw.slice(0, pos)).replace(/,/g, '').length : null;
    setText(next);
    if (composing) return;
    const c = checkYen(next, { min, max, unit, noun, grouping });
    onChange?.(c.ok ? c.value : null, c.ok);
  }

  return (
    <span className={`block ${wrapClassName}`} style={style}>
      <input
        ref={ref}
        id={id}
        data-yen=""
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errId : undefined}
        className={`${className} tabular-nums ${error ? '!border-red-500' : ''}`}
        onChange={(e) => update(e.target.value, e.target.selectionStart, (e.nativeEvent as InputEvent).isComposing === true)}
        onCompositionEnd={(e) => update(e.currentTarget.value, e.currentTarget.selectionStart, false)}
        onBlur={() => { if (text !== '') setTouched(true); }}
        onInvalid={(e) => {
          e.preventDefault(); // ブラウザ標準の吹き出しは出さない
          setTouched(true);
          const el = e.currentTarget;
          if (!el.form || el.form.querySelector(':invalid:not(fieldset)') === el) el.focus();
        }}
      />
      {name && <input type="hidden" name={name} disabled={disabled} value={r.ok ? (r.value ?? '') : text} />}
      {error && <span id={errId} role="alert" className="mt-1 block text-xs font-bold text-red-600">{error}</span>}
    </span>
  );
}

/** フォーム送信ではない保存ボタン用。使えない金額が残っていれば理由を出して false を返す。 */
export function yenInputsOk(root: ParentNode | null | undefined = typeof document === 'undefined' ? null : document): boolean {
  const bad = Array.from(root?.querySelectorAll<HTMLInputElement>('input[data-yen]') ?? []).filter((el) => !el.disabled && !el.checkValidity());
  bad[0]?.focus();
  return bad.length === 0;
}
