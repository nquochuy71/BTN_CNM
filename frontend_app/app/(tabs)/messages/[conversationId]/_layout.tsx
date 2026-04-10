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
      <Stack.Screen name="add-member" />
      <Stack.Screen name="member-list" />
      <Stack.Screen name="member-requests" />
      <Stack.Screen name="media-storage" />
    </Stack>
  );
}
