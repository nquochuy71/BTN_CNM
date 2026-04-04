import { Stack } from 'expo-router';
import React from 'react';

export default function ConversationLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="info" />
      <Stack.Screen name="group-settings" />
    </Stack>
  );
}
