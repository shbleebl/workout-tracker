import { formatDuration, formatNumber, formatTarget, parseDuration, parseNumber } from './format';
import { defaultExercise } from '../db/programs';

it('formats and reads durations', () => {
  expect(formatDuration(45)).toBe('0:45');
  expect(formatDuration(90)).toBe('1:30');
  expect(formatDuration(3725)).toBe('1:02:05');
  expect(parseDuration('1:30')).toBe(90);
  expect(parseDuration('90')).toBe(90);
  expect(parseDuration('1:02:05')).toBe(3725);
  expect(parseDuration('abc')).toBeNull();
  expect(parseDuration('')).toBeNull();
});

it('formats and reads numbers', () => {
  expect(formatNumber(135)).toBe('135');
  expect(formatNumber(2.5)).toBe('2.5');
  expect(parseNumber('142')).toBe(142);
  expect(parseNumber('2,5')).toBe(2.5);
  expect(parseNumber('')).toBeNull();
  expect(parseNumber('-5')).toBeNull();
  expect(parseNumber('x')).toBeNull();
});

it('summarizes targets for each exercise type', () => {
  const t = { ...defaultExercise, sets: 3, reps: 10, weightLb: 135, seconds: 45, distance: 1.5 };
  expect(formatTarget({ ...t, type: 'weight' })).toBe('3 × 10 @ 135 lb');
  expect(formatTarget({ ...t, type: 'weight', weightMode: 'label', weightLabel: 'Red band' })).toBe('3 × 10 @ Red band');
  expect(formatTarget({ ...t, type: 'weight' }, { withSets: false })).toBe('10 @ 135 lb');
  expect(formatTarget({ ...t, type: 'bodyweight' })).toBe('3 × 10 reps');
  expect(formatTarget({ ...t, type: 'time' })).toBe('3 × 0:45');
  expect(formatTarget({ ...t, type: 'distance' })).toBe('3 × 1.5 mi');
  expect(formatTarget({ ...t, type: 'distance', distance: 400, distanceUnit: 'm' })).toBe('3 × 400 m');
});
