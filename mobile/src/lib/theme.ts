import { DarkTheme, DefaultTheme, type Theme } from 'expo-router/react-navigation';

// Same colours as global.css, for navigation headers and the tab bar.
export const NAV_THEME: Record<'light' | 'dark', Theme> = {
  light: {
    ...DefaultTheme,
    colors: {
      background: '#F6F4EF',
      border: '#E3DFD6',
      card: '#FFFFFF',
      notification: '#B42318',
      primary: '#B4532F',
      text: '#16181D',
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      background: '#161412',
      border: '#36312C',
      card: '#1F1C19',
      notification: '#E0533F',
      primary: '#D0704C',
      text: '#F6F4EF',
    },
  },
};
