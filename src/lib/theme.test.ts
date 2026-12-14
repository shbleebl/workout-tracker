import { effectiveTheme, getTheme, setTheme } from './theme';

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
