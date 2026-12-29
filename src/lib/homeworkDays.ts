import type { Homework, HomeworkKind, Session } from '../db/db';
import { addDays, dateKey } from '../db/today';

export const kindLabels: Record<HomeworkKind, string> = { exercise: 'Exercise', cardio: 'Cardio', food: 'Food', other: 'Other' };
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const toDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Whether the plan asks for this homework on this day. */
export function dueOn(h: Homework, day: string): boolean {
  if (h.weekdays.length === 0) return day === h.startDate;
  return day >= h.startDate && (!h.endDate || day <= h.endDate) && h.weekdays.includes(toDate(day).getDay());
}

export const doneOn = (h: Homework, day: string) => h.doneDates.includes(day);

/** What to list for a day: everything due, plus anything done that the plan no longer asks for. */
export const homeworkOn = (list: Homework[], day: string) => list.filter((h) => dueOn(h, day) || doneOn(h, day));

export type DayMark = 'all' | 'some' | 'none';

/** The calendar's mark for a day, or null when there's no homework on it. */
export function dayMark(list: Homework[], day: string): DayMark | null {
  const items = homeworkOn(list, day);
  if (items.length === 0) return null;
  const done = items.filter((h) => doneOn(h, day)).length;
  return done === items.length ? 'all' : done ? 'some' : 'none';
}

/** "One day", "Every day" or "Mon, Wed, Fri". */
export function repeatLabel(h: Pick<Homework, 'weekdays'>): string {
  if (h.weekdays.length === 0) return 'One day';
  if (h.weekdays.length === 7) return 'Every day';
  return h.weekdays.map((d) => WEEKDAYS[d]).join(', ');
}

/** "Thu 24" */
export const shortDay = (day: string) => `${WEEKDAYS[toDate(day).getDay()]} ${Number(day.slice(8))}`;

/** "Since last time" always covers at least the last week, and at most a month. */
const MIN_DAYS = 7;
const MAX_DAYS = 31;

/**
 * Homework to ask about at the start of a session, up to the day before it.
 * It goes back to the day of the client's last finished session, but always at
 * least a week, so a second session soon after never hides what wasn't ticked.
 */
export function sinceLastTime(list: Homework[], sessions: Session[], current: Session) {
  const sessionDay = dateKey(new Date(current.startedAt));
  const last = Math.max(0, ...sessions.filter((s) => s.finishedAt !== null && s.id !== current.id && s.startedAt < current.startedAt).map((s) => s.startedAt));
  const earliest = addDays(sessionDay, -MAX_DAYS);
  const weekAgo = addDays(sessionDay, -MIN_DAYS);
  const lastDay = last ? dateKey(new Date(last)) : earliest;
  const from = lastDay > weekAgo ? weekAgo : lastDay < earliest ? earliest : lastDay;
  const days: string[] = [];
  for (let d = from; d < sessionDay; d = addDays(d, 1)) days.push(d);
  return {
    from,
    to: addDays(sessionDay, -1),
    rows: list
      .filter((h) => !h.extra)
      .map((homework) => ({ homework, days: days.filter((d) => dueOn(homework, d)) }))
      .filter((x) => x.days.length > 0),
  };
}
