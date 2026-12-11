import { useColorScheme } from 'react-native';

import { darkPalette, lightPalette } from '@/constants/palette';
import { useAppState } from '@/context/app-state';

export function useAppTheme() {
  const systemMode = useColorScheme();
  const { state } = useAppState();
  const dark = state.settings.theme === 'dark' || (state.settings.theme === 'system' && systemMode === 'dark');
  return { dark, colors: dark ? darkPalette : lightPalette };
}

