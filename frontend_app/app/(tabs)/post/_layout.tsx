import React from 'react';
import { Stack } from 'expo-router';

export default function PostLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="create" options={{ gestureEnabled: false }} />
      <Stack.Screen name="[postId]/edit" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
