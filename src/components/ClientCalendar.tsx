import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Homework, Session } from '../db/db';
import { listHomework, setHomeworkDone } from '../db/homework';
import { dateKey } from '../db/today';
import { progress } from '../db/sessions';
import { addMonths, dayTitle, monthCells, monthOf, monthTitle, sessionsByDay } from '../lib/calendar';
import { formatSetShort } from '../lib/history';
import { dayMark, doneOn, homeworkOn, kindLabels, repeatLabel, WEEKDAYS } from '../lib/homeworkDays';
import { HomeworkSheet } from './HomeworkSheet';

const markLabels = { all: 'homework done', some: 'some homework done', none: 'homework not done' };
const count = (n: number) => `${n} session${n === 1 ? '' : 's'}`;

/**
 * A client's month: days with a completed session are marked, and tapping a
 * day shows what was done and that day's homework, which can be ticked, added
 * and edited here. `onOpen` makes the sessions tappable; it's left out
 * during a session, so looking at the calendar never leaves the workout.
 */
export function ClientCalendar({ clientId, sessions, onOpen }: { clientId: string; sessions: Session[]; onOpen?: (sessionId: string) => void }) {
  const today = dateKey();
  const [month, setMonth] = useState(monthOf(today));
  const [selected, setSelected] = useState<string | null>(today);
  const homework = useLiveQuery(() => listHomework(clientId), [clientId]) ?? [];
  const [dialog, setDialog] = useState<'add' | 'extra' | Homework | null>(null);
  const days = sessionsByDay(sessions);
  const total = [...days].reduce((n, [day, list]) => (monthOf(day) === month ? n + list.length : n), 0);
  const onDay = selected ? (days.get(selected) ?? []) : [];
  const due = selected ? homeworkOn(homework, selected) : [];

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
          const mark = dayMark(homework, day);
          const upcoming = mark === 'none' && day >= today;
          return (
            <button
              key={day}
              type="button"
              className={`cal-day ${n ? 'cal-trained' : ''} ${day === today ? 'cal-today' : ''} ${day === selected ? 'cal-selected' : ''}`}
              aria-label={`${dayTitle(day)}${day === today ? ', today' : ''}${n ? `, ${count(n)}` : ''}${mark ? `, ${upcoming ? 'homework to do' : markLabels[mark]}` : ''}`}
              aria-pressed={day === selected}
              onClick={() => setSelected(day)}
            >
              {Number(day.slice(8))}
              {(n > 0 || mark) && (
                <span className="cal-mark">
                  {n > 0 && (n > 1 ? `✓ ${n}` : '✓')}
                  {mark && <span className={`hw-dot hw-${mark}`} />}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {homework.length > 0 && (
        <div className="cal-legend muted" aria-hidden>
          <span>✓ Session</span>
          <span>
            <span className="hw-dot hw-all" /> Homework done
          </span>
          <span>
            <span className="hw-dot hw-some" /> Some done
          </span>
          <span>
            <span className="hw-dot hw-none" /> Not done yet
          </span>
        </div>
      )}

      <div className="cal-details">
        {selected ? (
          <>
            <h3>{dayTitle(selected)}</h3>
            {onDay.length === 0 && due.length === 0 && <p className="muted">Nothing on this day.</p>}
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
            {due.map((h) => {
              const done = doneOn(h, selected);
              return (
                <div key={h.id} className="hw-item">
                  <button
                    type="button"
                    className="btn hw-check"
                    aria-label={`${h.title} done`}
                    aria-pressed={done}
                    disabled={selected > today}
                    onClick={() => setHomeworkDone([{ id: h.id, days: [selected] }], !done)}
                  >
                    ✓
                  </button>
                  <button type="button" className="hw-edit" aria-label={`Edit ${h.title}`} onClick={() => setDialog(h)}>
                    <span className="cal-summary">
                      <strong>{h.title}</strong>
                      <span className="muted">
                        {kindLabels[h.kind]} · {h.extra ? 'Extra' : repeatLabel(h)}
                      </span>
                      {h.details && <span className="hw-details">{h.details}</span>}
                    </span>
                    <span className="hw-edit-label" aria-hidden>
                      Edit
                    </span>
                  </button>
                </div>
              );
            })}
            <div className="cal-actions">
              <button type="button" className="btn" onClick={() => setDialog('add')}>
                + Homework
              </button>
              {selected <= today && (
                <button type="button" className="btn" onClick={() => setDialog('extra')}>
                  + Something extra
                </button>
              )}
            </div>
          </>
        ) : (
          <p className="muted">Tap a day to see it or add homework.</p>
        )}
      </div>
      {dialog && selected && (
        <HomeworkSheet
          clientId={clientId}
          day={selected}
          homework={typeof dialog === 'object' ? dialog : undefined}
          extra={dialog === 'extra'}
          onClose={() => setDialog(null)}
        />
      )}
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
