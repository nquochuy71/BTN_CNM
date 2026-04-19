import React from 'react';
import { Stack } from 'expo-router';

export default function MessagesLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="search" />
      <Stack.Screen name="create-group" />
      <Stack.Screen name="join/[shortId]" />
      <Stack.Screen name="[conversationId]" />
    </Stack>
  );
}
