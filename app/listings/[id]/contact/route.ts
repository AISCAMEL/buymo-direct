import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { openConversation, contactResumePath } from '@/lib/conversation-start';

// ログインしてから戻ってくる「問い合わせを続ける」URL。会話を作って、そのままチャットを開く。
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(request.url);
  const intent = url.searchParams.get('intent') ?? '';
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(new URL(`/login?redirect=${encodeURIComponent(contactResumePath(id, intent))}`, url.origin));
  }
  const to = await openConversation(supabase, user.id, id, intent);
  return NextResponse.redirect(new URL(to, url.origin));
}
