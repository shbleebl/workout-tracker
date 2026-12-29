import { useState } from 'react';
import type { Session } from '../db/db';
import { dateKey } from '../db/today';
import { progress } from '../db/sessions';
import { addMonths, dayTitle, monthCells, monthOf, monthTitle, sessionsByDay } from '../lib/calendar';
import { formatSetShort } from '../lib/history';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const count = (n: number) => `${n} session${n === 1 ? '' : 's'}`;

/**
 * A client's month: days with a completed session are marked, and tapping a
 * day shows what was done. `onOpen` makes the sessions tappable; it's left out
 * during a session, so looking at the calendar never leaves the workout.
 */
export function ClientCalendar({ sessions, onOpen }: { sessions: Session[]; onOpen?: (sessionId: string) => void }) {
  const today = dateKey();
  const [month, setMonth] = useState(monthOf(today));
  const [selected, setSelected] = useState<string | null>(today);
  const days = sessionsByDay(sessions);
  const total = [...days].reduce((n, [day, list]) => (monthOf(day) === month ? n + list.length : n), 0);
  const onDay = selected ? (days.get(selected) ?? []) : [];

  function show(next: string) {
    setMonth(next);
    setSelected(next === monthOf(today) ? today : null);
  }

  return (
    <div className="calendar">
      <div className="cal-header">
        <div aria-live="polite">
          <strong className="cal-month">{monthTitle(month)}</strong>
          <span className="muted"> · {count(total)}</span>
        </div>
        <div className="header-actions">
          {month !== monthOf(today) && (
            <button type="button" className="btn" onClick={() => show(monthOf(today))}>
              This month
            </button>
          )}
          <button type="button" className="btn btn-icon" aria-label="Previous month" onClick={() => show(addMonths(month, -1))}>
            ‹
          </button>
          <button type="button" className="btn btn-icon" aria-label="Next month" onClick={() => show(addMonths(month, 1))}>
            ›
          </button>
        </div>
      </div>

      <div className="cal-grid">
        {WEEKDAYS.map((d) => (
          <span key={d} className="cal-weekday" aria-hidden>
            {d}
          </span>
        ))}
        {monthCells(month).map((day, i) => {
          if (!day) return <span key={`blank${i}`} />;
          const n = days.get(day)?.length ?? 0;
          return (
            <button
              key={day}
              type="button"
              className={`cal-day ${n ? 'cal-trained' : ''} ${day === today ? 'cal-today' : ''} ${day === selected ? 'cal-selected' : ''}`}
              aria-label={`${dayTitle(day)}${day === today ? ', today' : ''}${n ? `, ${count(n)}` : ''}`}
              aria-pressed={day === selected}
              onClick={() => setSelected(day)}
            >
              {Number(day.slice(8))}
              {n > 0 && <span className="cal-mark">{n > 1 ? `✓ ${n}` : '✓'}</span>}
            </button>
          );
        })}
      </div>

      <div className="cal-details">
        {selected ? (
          <>
            <h3>{dayTitle(selected)}</h3>
            {onDay.length === 0 && <p className="muted">No completed sessions this day.</p>}
            {onDay.map((s) =>
              onOpen ? (
                <button key={s.id} type="button" className="cal-session" onClick={() => onOpen(s.id)}>
                  <SessionSummary session={s} />
                  <span className="cal-open" aria-hidden>
                    ›
                  </span>
                </button>
              ) : (
                <div key={s.id} className="cal-session">
                  <SessionSummary session={s} />
                </div>
              ),
            )}
          </>
        ) : (
          <p className="muted">Tap a day to see what was done.</p>
        )}
      </div>
    </div>
  );
}

/** The program, sets done, and each exercise's ticked sets. */
function SessionSummary({ session }: { session: Session }) {
  const p = progress(session);
  const done = session.entries.flatMap((e) => {
    const ticked = e.sets.filter((x) => x.done);
    return ticked.length ? [`${e.name}: ${ticked.map((x) => formatSetShort(e, x)).join(', ')}`] : [];
  });
  return (
    <span className="cal-summary">
      <strong>
        {session.groupName ? `${session.groupName} · ` : ''}
        {session.programName}
      </strong>
      <span className="muted">
        {p.done} of {p.total} sets
      </span>
      {done.map((line, i) => (
        <span key={i}>{line}</span>
      ))}
      {session.notes.trim() && <span className="muted">Notes: {session.notes.trim()}</span>}
    </span>
  );
}
