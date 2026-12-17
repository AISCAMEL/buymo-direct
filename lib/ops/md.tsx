// docs/legal/*.md を画面に出すための小さな Markdown 表示（見出し・表・箇条書き・引用・太字・リンクのみ）。
// 自前で書いた文書だけを表示する前提（外部入力は通さない）。HTML は解釈せず文字として出す。
import Link from 'next/link';
import React from 'react';

function inline(text: string, key: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${key}-${i++}`;
    if (t.startsWith('**')) out.push(<strong key={k} className="font-black text-navy-800">{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`')) out.push(<code key={k} className="rounded bg-slate-100 px-1 text-[0.9em]">{t.slice(1, -1)}</code>);
    else {
      const [, label, href] = t.match(/\[([^\]]+)\]\(([^)]+)\)/)!;
      const local = href.match(/^([\w-]+)\.md$/);
      out.push(local ? <Link key={k} href={`/mock/legal/${local[1]}`} className="font-bold text-accent-600 underline">{label}</Link> : <span key={k}>{label}</span>);
    }
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let n = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${n++}`;
    if (!line.trim()) { i++; continue; }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const lv = h[1].length;
      const cls = lv === 1 ? 'text-2xl font-black text-navy-800' : lv === 2 ? 'h-accent mt-6 text-xl font-black text-navy-800' : lv === 3 ? 'mt-4 text-lg font-black text-navy-800' : 'mt-3 font-black text-navy-700';
      const Tag = (`h${Math.min(lv + 0, 4)}`) as 'h1' | 'h2' | 'h3' | 'h4';
      blocks.push(<Tag key={key} className={cls}>{inline(h[2], key)}</Tag>);
      i++; continue;
    }
    if (/^---+\s*$/.test(line)) { blocks.push(<hr key={key} className="my-2 border-slate-200" />); i++; continue; }
    if (line.startsWith('>')) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push(<blockquote key={key} className="rounded-xl border-l-4 border-mustard-500 bg-mustard-50 px-4 py-3 text-sm leading-relaxed text-slate-700">{buf.map((b, j) => <p key={j} className={b.trim() ? '' : 'h-2'}>{inline(b, `${key}-${j}`)}</p>)}</blockquote>);
      continue;
    }
    if (line.trim().startsWith('|')) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) buf.push(lines[i++]);
      const head = cells(buf[0]);
      const body = buf.slice(2).map(cells);
      blocks.push(
        <div key={key} className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600"><tr>{head.map((c, j) => <th key={j} className="p-2.5 font-bold">{inline(c, `${key}-h${j}`)}</th>)}</tr></thead>
            <tbody>{body.map((r, ri) => <tr key={ri} className="border-t border-slate-100 align-top">{r.map((c, j) => <td key={j} className="p-2.5 text-slate-700">{inline(c, `${key}-${ri}-${j}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*-\s+/.test(line)) {
      const buf: { depth: number; text: string }[] = [];
      while (i < lines.length && /^\s*-\s+/.test(lines[i])) { const mm = lines[i].match(/^(\s*)-\s+(.*)$/)!; buf.push({ depth: mm[1].length >= 2 ? 1 : 0, text: mm[2] }); i++; }
      blocks.push(<ul key={key} className="flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed text-slate-700">{buf.map((b, j) => <li key={j} className={b.depth ? 'ml-5 list-[circle]' : ''}>{inline(b.text, `${key}-${j}`)}</li>)}</ul>);
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) buf.push(lines[i++].replace(/^\d+\.\s+/, ''));
      blocks.push(<ol key={key} className="flex list-decimal flex-col gap-1 pl-5 text-sm leading-relaxed text-slate-700">{buf.map((b, j) => <li key={j}>{inline(b, `${key}-${j}`)}</li>)}</ol>);
      continue;
    }
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|>|\||\s*-\s|\d+\.\s|---)/.test(lines[i])) buf.push(lines[i++]);
    if (!buf.length) { buf.push(lines[i++]); }
    blocks.push(<p key={key} className="text-sm leading-relaxed text-slate-700">{buf.map((b, j) => <React.Fragment key={j}>{j > 0 && <br />}{inline(b, `${key}-${j}`)}</React.Fragment>)}</p>);
  }
  return <div className="flex flex-col gap-3">{blocks}</div>;
}
