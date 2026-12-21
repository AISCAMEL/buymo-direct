// 廃車買取の「状態」と「入金・抹消・還付」の印をそろえる（どちらを操作しても、管理画面・マイページ・受付一覧が同じになる）。
export type HaishaStatus = 'pending' | 'assessing' | 'arranged' | 'picked_up' | 'paid' | 'erased' | 'refunded' | 'cancelled';
export type HaishaFlag = 'paid' | 'erased' | 'refunded';
const ORDER: HaishaStatus[] = ['pending', 'assessing', 'arranged', 'picked_up', 'paid', 'erased', 'refunded'];
const FLAGS: HaishaFlag[] = ['paid', 'erased', 'refunded'];

/** 状態を変えたときに一緒に付ける印（入金済・抹消完了・還付完了だけ。戻したときに印は消さない） */
export function flagsForStatus(status: HaishaStatus): Partial<Record<HaishaFlag, true>> {
  return (FLAGS as string[]).includes(status) ? { [status]: true } : {};
}

/** 印を付け外ししたあとの状態。印を付けたら進め（後戻りはしない）、今の状態の印を外したら1つ前へ戻す。キャンセルは変えない */
export function statusAfterFlag(row: { status: HaishaStatus } & Record<HaishaFlag, boolean>, field: HaishaFlag, value: boolean): HaishaStatus {
  if (row.status === 'cancelled') return row.status;
  if (value) return ORDER.indexOf(field) > ORDER.indexOf(row.status) ? field : row.status;
  if (row.status !== field) return row.status;
  return [...FLAGS].reverse().find((f) => f !== field && row[f] && ORDER.indexOf(f) < ORDER.indexOf(field)) ?? 'picked_up';
}
