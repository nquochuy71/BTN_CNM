import React, { useEffect } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useGlobalSearchParams, usePathname, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppAlertProvider } from '../src/contexts/AppAlertContext';
import { AppPreferencesProvider, useAppPreferences } from '../src/contexts/AppPreferencesContext';
import { useAuthStore } from '../src/store/useAuthStore';
import { normalizeInviteShortId } from '../src/utils/groupInviteLink';

// Prevent splash screen from auto-hiding
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppPreferencesProvider>
        <AppAlertProvider>
          <RootLayoutContent />
        </AppAlertProvider>
      </AppPreferencesProvider>
    </GestureHandlerRootView>
  );
}

function RootLayoutContent() {
  const { theme, isReady: isPreferencesReady } = useAppPreferences();
  const { isAuthenticated, isLoading, loadUser } = useAuthStore();
  const segments = useSegments();
  const pathname = usePathname();
  const globalSearchParams = useGlobalSearchParams<{ redirectShortId?: string | string[] }>();
  const router = useRouter();

  const redirectShortIdRaw = globalSearchParams?.redirectShortId;
  const redirectShortId = normalizeInviteShortId(
    Array.isArray(redirectShortIdRaw) ? redirectShortIdRaw[0] : redirectShortIdRaw || ''
  );

  const getJoinShortIdFromPath = () => {
    const match = String(pathname || '').match(/\/messages\/join\/([^/?#]+)/i);
    return normalizeInviteShortId(match?.[1] || '');
  };

  // Load user on app start
  useEffect(() => {
    loadUser();
  }, [loadUser]);

  // Hide splash screen when loading completes
  useEffect(() => {
    if (!isLoading && isPreferencesReady) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isLoading, isPreferencesReady]);

  // Handle authentication-based routing
  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const shortIdFromPath = getJoinShortIdFromPath();

    if (!isAuthenticated && !inAuthGroup) {
      // Not authenticated and not in auth screens - redirect to login
      if (shortIdFromPath) {
        router.replace({
          pathname: '/(auth)/login',
          params: { redirectShortId: shortIdFromPath },
        } as any);
        return;
      }
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      // Authenticated but in auth screens - redirect to main tabs
      if (redirectShortId) {
        router.replace(`/(tabs)/messages/join/${redirectShortId}` as any);
        return;
      }
      router.replace('/(tabs)/messages');
    }
  }, [isAuthenticated, segments, isLoading, redirectShortId, pathname, router]);

  if (isLoading || !isPreferencesReady) {
    return null;
  }

  return (
    <ThemeProvider value={theme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack
        screenOptions={{
          headerShown: false,
          cardStyle: {
            backgroundColor: theme === 'dark' ? '#000' : '#fff',
          },
        }}
      >
        {/* Auth Stack */}
        <Stack.Screen
          name="(auth)"
          options={{
            headerShown: false,
          }}
        />

        {/* Tabs Stack */}
        <Stack.Screen
          name="(tabs)"
          options={{
            headerShown: false,
          }}
        />

        {/* QR Scan Modal Screen */}
        <Stack.Screen 
          name="qr-scan" 
          options={{ 
            headerShown: false,
            presentation: 'fullScreenModal' 
          }} 
        />

        {/* 404 Not Found */}
        <Stack.Screen name="+not-found" />
      </Stack>

      <StatusBar
        barStyle={theme === 'dark' ? 'light-content' : 'dark-content'}
      />
    </ThemeProvider>
  );
}
