import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  THEME_STORAGE_KEY,
  useSettingsStore,
} from '../../src/stores/useSettingsStore';

describe('Settings Store Theme Toggle & Persistence', () => {
  const storageMap = new Map<string, string>();

  beforeEach(() => {
    storageMap.clear();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => storageMap.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storageMap.set(key, value);
        },
        removeItem: (key: string) => {
          storageMap.delete(key);
        },
      },
    });
    useSettingsStore.setState({ themeMode: 'deep-space' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to deep-space and switches cleanly to high-contrast', () => {
    expect(useSettingsStore.getState().themeMode).toBe('deep-space');

    useSettingsStore.getState().setThemeMode('high-contrast');
    expect(useSettingsStore.getState().themeMode).toBe('high-contrast');
    expect(storageMap.get(THEME_STORAGE_KEY)).toBe('high-contrast');
  });

  it('toggles back and forth between deep-space and high-contrast', () => {
    useSettingsStore.getState().toggleThemeMode();
    expect(useSettingsStore.getState().themeMode).toBe('high-contrast');
    expect(storageMap.get(THEME_STORAGE_KEY)).toBe('high-contrast');

    useSettingsStore.getState().toggleThemeMode();
    expect(useSettingsStore.getState().themeMode).toBe('deep-space');
    expect(storageMap.get(THEME_STORAGE_KEY)).toBe('deep-space');
  });
});
