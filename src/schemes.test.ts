import { schemeColours } from './lib/schemeColours';
import { SCHEMES, statusBarColor } from './lib/theme';

function brightness(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [hi, lo] = [brightness(a), brightness(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const all = SCHEMES.flatMap((s) => (['light', 'dark'] as const).map((mode) => ({ id: s.id, mode })));

it.each(all)('$id $mode has every colour, and its words are easy to read', ({ id, mode }) => {
  const c = schemeColours(id, mode);
  expect(c).toHaveProperty('bg-1');
  expect(Object.keys(c).sort()).toEqual(Object.keys(schemeColours('voltage', 'light')).sort());
  expect(statusBarColor(id, mode)).toBe(c['bg-1']);

  // 4.5 is the usual minimum for small words (WCAG AA), at every point of each fade
  const danger = mode === 'dark' ? '#ffc2cd' : '#a30f38';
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
