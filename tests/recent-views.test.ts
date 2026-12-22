import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterRecentViews, type RecentView } from '../lib/recent-views';

const view = (id: string): RecentView => ({ id, title: id, price: 1 });

test('最近見た履歴は存在し公開中の車両だけを残す', () => {
  const rows = [view('active-1'), view('deleted'), view('private')];
  assert.deepEqual(filterRecentViews(rows, ['active-1']), [rows[0]]);
  assert.deepEqual(filterRecentViews(rows, []), []);
});
