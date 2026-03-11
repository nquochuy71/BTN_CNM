import React from 'react';
import ChatPageClient from './ChatPageClient';

export async function generateStaticParams() {
  return [{ conversationId: 'placeholder' }];
}

export default function ChatConversationPage() {
  return <ChatPageClient />;
}
