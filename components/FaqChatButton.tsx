'use client';

import { MessageCircle } from 'lucide-react';

export function FaqChatButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent('buymo:open-chat', { detail: {} }))}
      className="btn-accent inline-flex items-center gap-1"
    >
      <MessageCircle className="h-4 w-4" /> AIチャットで聞く
    </button>
  );
}
