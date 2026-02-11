import React from 'react';
import { Stack } from 'expo-router';

export default function ContactsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="friend-requests" />
      <Stack.Screen name="sent-requests" />
      <Stack.Screen name="blocked" />
      <Stack.Screen name="search" />
      <Stack.Screen name="suggestions" />
    </Stack>
  );
}
