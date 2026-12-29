import { useLiveQuery } from 'dexie-react-hooks';
import type { Session } from '../db/db';
import { listHomework, setHomeworkDone } from '../db/homework';
import { dayTitle } from '../lib/calendar';
import { doneOn, shortDay, sinceLastTime } from '../lib/homeworkDays';

/** At the top of a session: homework due since the last one, to ask about and tick off. */
export function SinceLastTime({ session, sessions }: { session: Session; sessions: Session[] }) {
  const homework = useLiveQuery(() => listHomework(session.clientId), [session.clientId]) ?? [];
  const assigned = homework.filter((h) => !h.extra);
  if (assigned.length === 0) return null;
  const { rows, from, to } = sinceLastTime(homework, sessions, session);
  const range = `${shortDay(from)} to ${shortDay(to)}`;
  if (rows.length === 0) {
    return (
      <section className="card" aria-label="Since last time">
        <h2>Since last time</h2>
        <p className="muted hw-none-due">No homework was due {range}. Anything due today comes up next time.</p>
      </section>
    );
  }
  const total = rows.reduce((n, r) => n + r.days.length, 0);
  const done = rows.reduce((n, r) => n + r.days.filter((d) => doneOn(r.homework, d)).length, 0);

  return (
    <section className="card" aria-label="Since last time">
      <div className="card-header">
        <div>
          <h2>Since last time</h2>
          <span className="muted">
            {done} of {total} homework done · {range}
          </span>
        </div>
        <button className="btn" disabled={done === total} onClick={() => setHomeworkDone(rows.map((r) => ({ id: r.homework.id, days: r.days })), true)}>
          All done
        </button>
      </div>
      {rows.map(({ homework: h, days }) => (
        <div key={h.id} className="hw-row">
          <div className="hw-text">
            <strong>{h.title}</strong>
            {h.details && <span className="muted hw-details">{h.details}</span>}
          </div>
          <div className="hw-chips">
            {days.map((d) => {
              const on = doneOn(h, d);
              return (
                <button
                  key={d}
                  className="btn hw-chip"
                  aria-pressed={on}
                  aria-label={`${h.title}, ${dayTitle(d)}`}
                  onClick={() => setHomeworkDone([{ id: h.id, days: [d] }], !on)}
                >
                  {on ? '✓ ' : ''}
                  {shortDay(d)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
