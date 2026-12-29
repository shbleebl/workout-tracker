import { useEffect, useState } from 'react';

/** Light, dark, or follow the iPad's own setting. Stored on this device only. */
export type Theme = 'light' | 'dark' | 'system';

/** The colour schemes to pick from, with the status bar's colour (the top of the page) in light and dark. Colours are in schemes.css. */
export const SCHEMES = [
  { id: 'voltage', name: 'Voltage', light: '#dde4e8', dark: '#343b42' },
  { id: 'dusk', name: 'Dusk', light: '#d9d6ff', dark: '#3c38b4' },
  { id: 'ember', name: 'Ember', light: '#ffe0cc', dark: '#5d2747' },
  { id: 'track', name: 'Track day', light: '#c5ecea', dark: '#0f5a60' },
] as const;
export type Scheme = (typeof SCHEMES)[number]['id'];

const KEY = 'theme';
const SCHEME_KEY = 'scheme';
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

export function getScheme(): Scheme {
  const saved = localStorage.getItem(SCHEME_KEY);
  return SCHEMES.find((s) => s.id === saved)?.id ?? 'voltage';
}

export const statusBarColor = (scheme: Scheme, shown: 'light' | 'dark'): string => SCHEMES.find((s) => s.id === scheme)![shown];

export function applyTheme(theme: Theme = getTheme()) {
  const shown = effectiveTheme(theme);
  const scheme = getScheme();
  document.documentElement.dataset.theme = shown;
  document.documentElement.dataset.scheme = scheme;
  // Colour of the iPad's status bar area.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', statusBarColor(scheme, shown));
}

export function setTheme(theme: Theme) {
  localStorage.setItem(KEY, theme);
  applyTheme(theme);
  window.dispatchEvent(new Event('themechange'));
}

export function setScheme(scheme: Scheme) {
  localStorage.setItem(SCHEME_KEY, scheme);
  applyTheme();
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

export function useScheme(): [Scheme, (s: Scheme) => void] {
  const [scheme, set] = useState(getScheme);
  useEffect(() => {
    const on = () => set(getScheme());
    window.addEventListener('themechange', on);
    return () => window.removeEventListener('themechange', on);
  }, []);
  return [scheme, setScheme];
}
