import { dayStatus, findBreaks, finishBeforeStart, formatMinutes, toTime } from './daySchedule';

const row = (id: string, start: string, end: string) => ({ id, start, end });
const at = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const day = [row('alex', '09:00', '10:00'), row('blair', '10:00', '11:00'), row('group', '12:30', '13:30'), row('casey', '14:00', '15:00')];
const show = (rows: typeof day) => findBreaks(rows).map((b) => `${toTime(b.start)}-${toTime(b.end)} ${b.beforeId}`);

it('finds the gaps between clients', () => {
  expect(show(day)).toEqual(['11:00-12:30 group', '13:30-14:00 casey']);
  // The list's order doesn't matter, only the times
  expect(show([...day].reverse())).toEqual(['11:00-12:30 group', '13:30-14:00 casey']);
});

it('shows even a 1-minute break, and none when back to back', () => {
  expect(show([row('t2', '23:30', '23:57'), row('t3', '23:58', '23:59')])).toEqual(['23:57-23:58 t3']);
  expect(show([row('a', '09:00', '10:00'), row('b', '10:00', '11:00')])).toEqual([]);
});

it('needs only the next start: a missing or mixed-up finish still ends the break', () => {
  // The finish was set to 11:59 AM instead of PM
  expect(show([row('t2', '23:30', '23:57'), row('t3', '23:58', '11:59')])).toEqual(['23:57-23:58 t3']);
  expect(finishBeforeStart(row('t3', '23:58', '11:59'))).toBe(true);
  expect(finishBeforeStart(row('t3', '23:58', ''))).toBe(false);
  // Unknown finish: can't say when the break after it would begin
  expect(show([row('a', '09:00', '10:00'), row('x', '10:30', ''), row('b', '13:00', '14:00')])).toEqual(['10:00-10:30 x']);
  expect(show([row('a', '09:00', '10:00'), row('x', '', '11:00'), row('b', '13:00', '14:00')])).toEqual(['10:00-13:00 b']);
  expect(show([])).toEqual([]);
});

it('treats overlapping clients as one busy stretch', () => {
  expect(show([row('a', '09:00', '12:00'), row('b', '09:30', '10:00'), row('c', '12:30', '13:00')])).toEqual(['12:00-12:30 c']);
});

it('says what is happening now', () => {
  expect(dayStatus([row('x', '', '')], at('09:00'))).toBeNull();
  expect(dayStatus(day, at('08:00'))).toMatchObject({ kind: 'free', onBreak: false, next: { id: 'alex' } });
  // On the dot, the next client is the current one
  expect(dayStatus(day, at('10:00'))).toMatchObject({ kind: 'busy', current: [{ id: 'blair' }], nextBreak: { beforeId: 'group' } });
  expect(dayStatus(day, at('11:00'))).toMatchObject({ kind: 'free', onBreak: true, next: { id: 'group' } });
  expect(dayStatus(day, at('14:30'))).toMatchObject({ kind: 'busy', nextBreak: null, dayEnds: at('15:00') });
  expect(dayStatus(day, at('15:00'))).toEqual({ kind: 'done' });
  // No finish time: here until the next client starts
  const open = [row('x', '09:00', ''), row('b', '11:00', '12:00')];
  expect(dayStatus(open, at('10:59'))).toMatchObject({ kind: 'busy', current: [{ id: 'x', end: null }] });
  expect(dayStatus(open, at('11:00'))).toMatchObject({ kind: 'busy', current: [{ id: 'b' }] });
});

it('writes lengths of time', () => {
  expect([0, 25, 60, 90].map(formatMinutes)).toEqual(['0 min', '25 min', '1 h', '1 h 30 min']);
});
