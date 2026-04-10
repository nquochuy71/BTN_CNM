import { useCallback, useMemo } from 'react';
import { useAppPreferences } from '@/src/contexts/AppPreferencesContext';
import { fallbackLanguage, translations, type TranslationParams } from '@/src/i18n/translations';

const interpolate = (template: string, params?: TranslationParams) => {
  if (!params) {
    return template;
  }

  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = params[key];
    return value === undefined || value === null ? '' : String(value);
  });
};

export function useI18n() {
  const { language } = useAppPreferences();

  const dictionary = useMemo(
    () => translations[language] ?? translations[fallbackLanguage],
    [language]
  );

  const t = useCallback(
    (key: string, params?: TranslationParams) => {
      const fallbackValue = translations[fallbackLanguage][key] ?? key;
      const template = dictionary[key] ?? fallbackValue;
      return interpolate(template, params);
    },
    [dictionary]
  );

  return {
    language,
    t,
  };
}
