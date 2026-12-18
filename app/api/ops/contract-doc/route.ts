import { NextResponse } from 'next/server';
import { createHash, randomUUID } from 'node:crypto';
import { adminContext } from '@/lib/admin';
import { liveAllowed } from '@/lib/ops-core/live';
import { createServiceClient } from '@/lib/supabase/service';

export const dynamic = 'force-dynamic';
const MAX = 10 * 1024 * 1024;
const TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

// 締結済み書面の保存（非公開の保管場所）。保存先とハッシュを返し、契約の記録に残す。
export async function POST(req: Request) {
  const admin = await adminContext();
  if (!admin) return NextResponse.json({ ok: false, error: '管理者としてログインしてください' }, { status: 401 });
  if (!liveAllowed()) return NextResponse.json({ ok: false, error: 'この環境では書面を保存しません。' }, { status: 403 });
  const fd = await req.formData().catch(() => null);
  const file = fd?.get('file');
  const contractId = String(fd?.get('contract_id') ?? '');
  if (!(file instanceof File) || !/^[0-9a-f-]{36}$/i.test(contractId)) return NextResponse.json({ ok: false, error: '書面を選んでください' }, { status: 400 });
  if (file.size > MAX || !TYPES.has(file.type)) return NextResponse.json({ ok: false, error: 'PDFか画像（10MBまで）にしてください' }, { status: 400 });
  const buf = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash('sha256').update(buf).digest('hex');
  const ext = file.type === 'application/pdf' ? 'pdf' : file.type.split('/')[1];
  const path = `${contractId}/${randomUUID()}.${ext}`;
  const { error } = await createServiceClient().storage.from('ops-contracts').upload(path, buf, { contentType: file.type, upsert: false });
  if (error) return NextResponse.json({ ok: false, error: '保存できませんでした' }, { status: 500 });
  return NextResponse.json({ ok: true, path: `ops-contracts/${path}`, sha256 });
}
