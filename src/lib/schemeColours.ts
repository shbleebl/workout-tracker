import css from '../schemes.css?raw';
import type { Scheme } from './theme';

/** A scheme's raw colours from schemes.css ("card-1", "hot-2"…), for places CSS can't reach, like the shared pictures. */
export function schemeColours(id: Scheme, mode: 'light' | 'dark'): Record<string, string> {
  const selector = `[data-scheme='${id}']${mode === 'dark' ? "[data-theme='dark']" : ''} {`;
  const start = css.indexOf(selector) + selector.length;
  return Object.fromEntries([...css.slice(start, css.indexOf('}', start)).matchAll(/--([\w-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]));
}
