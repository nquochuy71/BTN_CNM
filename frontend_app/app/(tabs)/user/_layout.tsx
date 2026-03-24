import React from 'react';
import { Stack } from 'expo-router';

export default function UserLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="[userId]/index" />
      <Stack.Screen name="[userId]/settings" />
    </Stack>
  );
}
