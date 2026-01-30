import React from 'react';
import ChatClient from './ChatClient';

export async function generateStaticParams() {
  return [];
}

export default function ChatWithIdPage() {
  return <ChatClient />;
}
