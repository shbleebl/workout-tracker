import css from './schemes.css?raw';
import { SCHEMES, statusBarColor } from './lib/theme';

/** The colours in one scheme's light or dark set. */
function colours(id: string, dark: boolean) {
  const selector = `[data-scheme='${id}']${dark ? "[data-theme='dark']" : ''} {`;
  const start = css.indexOf(selector);
  expect(start).toBeGreaterThan(-1);
  const body = css.slice(start + selector.length, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]));
}

function brightness(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [hi, lo] = [brightness(a), brightness(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const all = SCHEMES.flatMap((s) => [false, true].map((dark) => ({ id: s.id, mode: dark ? 'dark' : 'light', dark })));

it.each(all)('$id $mode has every colour, and its words are easy to read', ({ id, dark }) => {
  const c = colours(id, dark);
  expect(Object.keys(c).sort()).toEqual(Object.keys(colours('voltage', false)).sort());
  expect(statusBarColor(id, dark ? 'dark' : 'light')).toBe(c['bg-1']);

  // 4.5 is the usual minimum for small words (WCAG AA), at every point of each fade
  const danger = dark ? '#ffc2cd' : '#a30f38';
  const pairs: [string, string[]][] = [
    ['text', ['bg-1', 'bg-2', 'bg-3', 'card-1', 'card-2', 'card-3', 'key-1', 'key-2', 'cool-soft']],
    ['muted', ['bg-1', 'bg-2', 'bg-3', 'card-1', 'card-2', 'card-3', 'key-1', 'key-2']],
    ['link', ['bg-1', 'bg-2', 'card-1', 'card-2', 'card-3', 'key-1', 'key-2']],
    ['cool-text', ['card-1', 'card-2', 'card-3', 'cool-soft']],
    ['on-hot', ['hot-1', 'hot-2']],
    ['on-cool', ['cool-1', 'cool-2']],
  ];
  const tooFaint = pairs.flatMap(([words, on]) => on.map((b) => ({ words, on: b, ratio: +contrast(c[words], c[b]).toFixed(2) }))).filter((x) => x.ratio < 4.5);
  for (const b of ['card-1', 'card-2', 'card-3']) if (contrast(danger, c[b]) < 4.5) tooFaint.push({ words: 'danger', on: b, ratio: contrast(danger, c[b]) });
  expect(tooFaint).toEqual([]);
});
