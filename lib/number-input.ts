// 数値の入力欄で、先頭に残った余計な 0 を取りのぞく（「02014」→「2014」、「0」「0.5」はそのまま）。
export function trimLeadingZeros(s: string): string {
  return s.replace(/^(-?)0+(?=\d)/, '$1');
}
