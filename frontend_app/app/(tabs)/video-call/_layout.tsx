import React from 'react';
import { Stack } from 'expo-router';

export default function VideoCallLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="incoming" />
      <Stack.Screen name="[callId]" />
      <Stack.Screen name="group/[conversationId]" />
    </Stack>
  );
}
