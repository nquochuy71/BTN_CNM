import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';

export type AppTheme = 'light' | 'dark';
export type AppLanguage = 'vi' | 'en';

type AppPreferencesContextValue = {
  theme: AppTheme;
  language: AppLanguage;
  isReady: boolean;
  setTheme: (theme: AppTheme) => Promise<void>;
  setLanguage: (language: AppLanguage) => Promise<void>;
};

const THEME_PREFERENCE_KEY = 'app_theme_preference_v1';
const LANGUAGE_PREFERENCE_KEY = 'app_language_preference_v1';

const AppPreferencesContext = createContext<AppPreferencesContextValue | undefined>(undefined);

type AppPreferencesProviderProps = {
  children: React.ReactNode;
};

export function AppPreferencesProvider({ children }: AppPreferencesProviderProps) {
  const systemScheme = useColorScheme();
  const systemTheme: AppTheme = systemScheme === 'dark' ? 'dark' : 'light';

  const [themePreference, setThemePreference] = useState<AppTheme | null>(null);
  const [language, setLanguageState] = useState<AppLanguage>('vi');
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const loadPreferences = async () => {
      try {
        const [storedTheme, storedLanguage] = await Promise.all([
          SecureStore.getItemAsync(THEME_PREFERENCE_KEY),
          SecureStore.getItemAsync(LANGUAGE_PREFERENCE_KEY),
        ]);

        if (storedTheme === 'light' || storedTheme === 'dark') {
          setThemePreference(storedTheme);
        } else {
          setThemePreference(null);
        }

        if (storedLanguage === 'vi' || storedLanguage === 'en') {
          setLanguageState(storedLanguage);
        }
      } catch (error) {
        console.warn('[AppPreferences] Failed to load preferences:', error);
      } finally {
        setIsReady(true);
      }
    };

    void loadPreferences();
  }, []);

  useEffect(() => {
    // Keep existing useColorScheme()-based screens in sync with local preference.
    Appearance.setColorScheme(themePreference);
  }, [themePreference]);

  const setTheme = useCallback(async (theme: AppTheme) => {
    setThemePreference(theme);

    try {
      await SecureStore.setItemAsync(THEME_PREFERENCE_KEY, theme);
    } catch (error) {
      console.warn('[AppPreferences] Failed to save theme preference:', error);
    }
  }, []);

  const setLanguage = useCallback(async (nextLanguage: AppLanguage) => {
    setLanguageState(nextLanguage);

    try {
      await SecureStore.setItemAsync(LANGUAGE_PREFERENCE_KEY, nextLanguage);
    } catch (error) {
      console.warn('[AppPreferences] Failed to save language preference:', error);
    }
  }, []);

  const theme: AppTheme = themePreference ?? systemTheme;

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      theme,
      language,
      isReady,
      setTheme,
      setLanguage,
    }),
    [theme, language, isReady, setTheme, setLanguage]
  );

  return <AppPreferencesContext.Provider value={value}>{children}</AppPreferencesContext.Provider>;
}

export function useAppPreferences() {
  const context = useContext(AppPreferencesContext);

  if (!context) {
    throw new Error('useAppPreferences must be used inside AppPreferencesProvider');
  }

  return context;
}
