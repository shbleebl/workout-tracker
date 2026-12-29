import type { SessionEntry } from '../db/db';
import { nextSet } from './nextSet';

const entry = (ticks: string, groupId: string | null = null) => ({ groupId, sets: [...ticks].map((t) => ({ done: t === 'x' })) }) as unknown as SessionEntry;

it('points at the set after the last one ticked', () => {
  expect(nextSet([entry('---'), entry('--')])).toEqual({ entry: 0, set: 0 });
  expect(nextSet([entry('x--'), entry('--')])).toEqual({ entry: 0, set: 1 });
  expect(nextSet([entry('xxx'), entry('--')])).toEqual({ entry: 1, set: 0 });
  // The first exercise was skipped: carry on from where they are, then come back to it
  expect(nextSet([entry('---'), entry('x-')])).toEqual({ entry: 1, set: 1 });
  expect(nextSet([entry('---'), entry('xx')])).toEqual({ entry: 0, set: 0 });
});

it('goes round by round in a superset, and stops when everything is ticked', () => {
  expect(nextSet([entry('x-', 's'), entry('--', 's')])).toEqual({ entry: 1, set: 0 });
  expect(nextSet([entry('x-', 's'), entry('x-', 's'), entry('-')])).toEqual({ entry: 0, set: 1 });
  expect(nextSet([entry('xx'), entry('x')])).toBeNull();
  expect(nextSet([])).toBeNull();
});
