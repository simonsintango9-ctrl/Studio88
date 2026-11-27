import { useEffect } from 'react';
import { TerminalWorkspace } from './app/TerminalWorkspace';
import { useSettingsStore } from './stores/useSettingsStore';

export default function App() {
  const themeMode = useSettingsStore((s) => s.themeMode);

  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'deep-space') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [themeMode]);

  return <TerminalWorkspace />;
}
