import React from 'react';
import ChatClient from './ChatClient';

export async function generateStaticParams() {
  return [{ conversationId: 'placeholder' }];
}

export default function ChatWithIdPage() {
  return <ChatClient />;
}
