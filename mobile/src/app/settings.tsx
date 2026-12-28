import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Choice } from '@/components/choice';
import { Group } from '@/components/screen';
import { Label } from '@/components/ui/label';
import { setLanguage, useI18n } from '@/lib/i18n';
import { savedTheme, setTheme } from '@/lib/theme';

export default function Settings() {
  const { t, choice: language } = useI18n();
  const [theme, setShownTheme] = useState(savedTheme);

  const themes = [
    { value: 'system', label: t('settings.sameAsPhone') },
    { value: 'light', label: t('settings.light') },
    { value: 'dark', label: t('settings.dark') },
  ] as const;
  // Each language in its own language.
  const languages = [
    { value: 'system', label: t('settings.sameAsPhone') },
    { value: 'en', label: 'English' },
    { value: 'sl', label: 'Slovenščina' },
  ] as const;

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 px-4 pb-8 pt-2">
      <Group>
        <View className="gap-2" role="radiogroup" aria-label={t('settings.theme')}>
          <Label>{t('settings.theme')}</Label>
          {themes.map(({ value, label }) => (
            <Choice
              key={value}
              role="radio"
              label={label}
              selected={theme === value}
              onPress={() => {
                setTheme(value);
                setShownTheme(value);
              }}
            />
          ))}
        </View>
      </Group>
      <Group>
        <View className="gap-2" role="radiogroup" aria-label={t('settings.language')}>
          <Label>{t('settings.language')}</Label>
          {languages.map(({ value, label }) => (
            <Choice
              key={value}
              role="radio"
              label={label}
              selected={language === value}
              onPress={() => setLanguage(value)}
            />
          ))}
        </View>
      </Group>
    </ScrollView>
  );
}
