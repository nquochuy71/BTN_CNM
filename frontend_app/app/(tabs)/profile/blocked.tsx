import React from 'react';
import { Redirect } from 'expo-router';

export default function LegacyBlockedRoute() {
  return <Redirect href="/(tabs)/profile/settings/blocked" />;
}
