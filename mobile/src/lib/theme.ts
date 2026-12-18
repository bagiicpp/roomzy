import { DarkTheme, DefaultTheme, type Theme } from 'expo-router/react-navigation';

const fonts: Theme['fonts'] = {
  regular: { fontFamily: 'FamiljenGrotesk_400Regular', fontWeight: 'normal' },
  medium: { fontFamily: 'FamiljenGrotesk_500Medium', fontWeight: 'normal' },
  bold: { fontFamily: 'FamiljenGrotesk_600SemiBold', fontWeight: 'normal' },
  heavy: { fontFamily: 'FamiljenGrotesk_700Bold', fontWeight: 'normal' },
};

// Same colours as global.css, for navigation headers and the tab bar.
export const NAV_THEME: Record<'light' | 'dark', Theme> = {
  light: {
    ...DefaultTheme,
    fonts,
    colors: {
      background: '#EAF0F6',
      border: '#C6D3E1',
      card: '#FFFFFF',
      notification: '#A8281C',
      primary: '#17202E',
      text: '#17202E',
    },
  },
  dark: {
    ...DarkTheme,
    fonts,
    colors: {
      background: '#0F1620',
      border: '#2E3B4A',
      card: '#1A2431',
      notification: '#F0806E',
      primary: '#EEF3F8',
      text: '#EEF3F8',
    },
  },
};
