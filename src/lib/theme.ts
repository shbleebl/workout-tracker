import { useEffect, useState } from 'react';

/** Light, dark, or follow the iPad's own setting. Stored on this device only. */
export type Theme = 'light' | 'dark' | 'system';

const KEY = 'theme';
const darkQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)');

export function getTheme(): Theme {
  const t = localStorage.getItem(KEY);
  return t === 'dark' || t === 'system' ? t : 'light';
}

/** The colours actually shown, after "Match iPad" is worked out. */
export function effectiveTheme(theme: Theme = getTheme()): 'light' | 'dark' {
  if (theme === 'system') return darkQuery()?.matches ? 'dark' : 'light';
  return theme;
}

export function applyTheme(theme: Theme = getTheme()) {
  const shown = effectiveTheme(theme);
  document.documentElement.dataset.theme = shown;
  // Colour of the iPad's status bar area.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', shown === 'dark' ? '#0f1115' : '#f4f5f7');
}

export function setTheme(theme: Theme) {
  localStorage.setItem(KEY, theme);
  applyTheme(theme);
  window.dispatchEvent(new Event('themechange'));
}

/** Applies the theme and keeps "Match iPad" in step when the iPad switches. */
export function watchTheme() {
  applyTheme();
  const q = darkQuery();
  const onChange = () => {
    if (getTheme() === 'system') applyTheme();
  };
  q?.addEventListener?.('change', onChange);
  return () => q?.removeEventListener?.('change', onChange);
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, set] = useState(getTheme);
  useEffect(() => {
    const on = () => set(getTheme());
    window.addEventListener('themechange', on);
    return () => window.removeEventListener('themechange', on);
  }, []);
  return [theme, setTheme];
}
