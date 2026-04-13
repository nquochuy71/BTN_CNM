import React from 'react';
import { Stack } from 'expo-router';

export default function ProfileLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="[userId]" />
      <Stack.Screen name="edit" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="settings/blocked" />
      <Stack.Screen name="blocked" />
      <Stack.Screen name="friends" />
      <Stack.Screen name="change-password" />
      <Stack.Screen name="privacy" />
    </Stack>
  );
}
