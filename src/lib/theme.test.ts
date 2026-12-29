import { effectiveTheme, getScheme, getTheme, setScheme, setTheme } from './theme';

function fakeIpadDark(dark: boolean) {
  window.matchMedia = ((q: string) => ({ matches: dark && q.includes('dark'), addEventListener() {}, removeEventListener() {} })) as never;
}

beforeEach(() => localStorage.clear());

it('is light until something else is chosen', () => {
  expect(getTheme()).toBe('light');
  expect(effectiveTheme()).toBe('light');
});

it('switches the page to dark and remembers it', () => {
  setTheme('dark');
  expect(getTheme()).toBe('dark');
  expect(document.documentElement.dataset.theme).toBe('dark');
  setTheme('light');
  expect(document.documentElement.dataset.theme).toBe('light');
});

it('Match iPad follows the iPad setting', () => {
  fakeIpadDark(true);
  setTheme('system');
  expect(document.documentElement.dataset.theme).toBe('dark');
  fakeIpadDark(false);
  expect(effectiveTheme()).toBe('light');
});

it('remembers the colour scheme, and falls back when it is unknown', () => {
  localStorage.clear();
  expect(getScheme()).toBe('voltage');
  setScheme('dusk');
  expect(getScheme()).toBe('dusk');
  expect(document.documentElement.dataset.scheme).toBe('dusk');
  localStorage.setItem('scheme', 'no longer here');
  expect(getScheme()).toBe('voltage');
});
