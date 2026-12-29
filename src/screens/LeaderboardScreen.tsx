import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { addDays, dateKey } from '../db/today';
import { NavIcon } from '../components/NavIcon';
import { LeaderboardMembers } from '../components/LeaderboardMembers';
import { ShareLeaderboard } from '../components/ShareLeaderboard';
import { addMonths, monthCells, monthOf, monthTitle } from '../lib/calendar';
import { buildLeaderboard, CATEGORIES, type Place } from '../lib/leaderboard';

/** Days into the next month when it's still normal to be recording last month's homework. */
const LATE_DAYS = 7;

function monthNote(month: string, today: string): string {
  if (month === monthOf(today)) {
    const left = monthCells(month).filter((d) => d && d > today).length;
    return left === 0 ? 'Last day' : `${left} day${left === 1 ? '' : 's'} left`;
  }
  return monthOf(addDays(today, -LATE_DAYS)) === month ? 'Still settling: late homework counts' : 'Finished';
}

/** Places in order, each with a bar showing how close it is to `best`. */
function Places({ places, best, format }: { places: Place[]; best: number; format: (value: number) => string }) {
  return (
    <ol className="lb-places">
      {places.map((p) => (
        <li key={p.clientId} className={p.place === 1 ? 'lb-first' : ''}>
          <span className="lb-place">{p.place}</span>
          <span className="lb-name">{p.name}</span>
          <span className="lb-value">{format(p.value)}</span>
          <span className="bar" aria-hidden="true">
            <span className="bar-fill" style={{ width: `${Math.min(100, (p.value / best) * 100)}%` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}

export function LeaderboardScreen() {
  const today = dateKey();
  const [month, setMonth] = useState(monthOf(today));
  const [choosing, setChoosing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const data = useLiveQuery(async () => {
    const [clients, sessions, homework] = await Promise.all([db.clients.toArray(), db.sessions.toArray(), db.homework.toArray()]);
    return { clients, sessions, homework };
  }, []);
  if (!data) return null;

  const members = data.clients.filter((c) => c.onLeaderboard).length;
  const { categories, overall } = buildLeaderboard(data.clients, data.sessions, data.homework, month, today);
  const leaders = overall.filter((p) => p.place === 1);
  const rest = overall.filter((p) => p.place > 1);
  const current = month === monthOf(today);
  // Categories with results first; the rest still show what they're for.
  const cards = [...CATEGORIES].sort((a, b) => Number(!categories[a.id].length) - Number(!categories[b.id].length));

  return (
    <section>
      <div className="screen-header lb-header">
        <div>
          <h1>Leaderboard</h1>
          <p className="muted session-sub" aria-live="polite">
            {monthTitle(month)} · {monthNote(month, today)}
          </p>
        </div>
        <div className="header-actions">
          <button className="btn btn-icon" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
            ‹
          </button>
          <button className="btn btn-icon" aria-label="Next month" disabled={current} onClick={() => setMonth(addMonths(month, 1))}>
            ›
          </button>
          <button className="btn" onClick={() => setChoosing(true)}>
            Who’s in ({members})
          </button>
          <button className="btn btn-primary" disabled={overall.length === 0} onClick={() => setSharing(true)}>
            Share picture
          </button>
        </div>
      </div>

      {members === 0 ? (
        <div className="card empty">
          <p>No one is on the leaderboard yet. Everyone starts off it, so you can ask them first.</p>
          <button className="btn btn-primary" onClick={() => setChoosing(true)}>
            Choose clients
          </button>
        </div>
      ) : (
        <>
          <section className="lb-overall" aria-label="Overall">
            <div className="lb-winner">
              <span className="lb-label">
                <NavIcon name="leaderboard" /> {current ? 'Overall leader' : 'Overall winner'}
              </span>
              <strong className="lb-leader">{leaders.length ? leaders.map((p) => p.name).join(' & ') : current ? 'No points yet' : 'No results'}</strong>
              {leaders.length > 0 && (
                <span className="lb-points">
                  <strong>{leaders[0].value}</strong> points
                </span>
              )}
            </div>
            {rest.length > 0 && (
              <div className="card lb-card">
                <h2>{current ? 'Chasing' : 'Runners-up'}</h2>
                <Places places={rest} best={leaders[0].value} format={(v) => `${v} point${v === 1 ? '' : 's'}`} />
              </div>
            )}
          </section>

          <div className="lb-grid">
            {cards.map((c) => (
              <section key={c.id} className={`card lb-card ${categories[c.id].length ? '' : 'lb-empty'}`} aria-label={c.title}>
                <h2>{c.title}</h2>
                <p className="muted lb-about">{c.about}</p>
                {categories[c.id].length === 0 ? (
                  <p className="muted lb-none">{current ? 'No results yet' : 'No results'}</p>
                ) : (
                  <Places places={categories[c.id]} best={categories[c.id][0].value} format={c.format} />
                )}
              </section>
            ))}
          </div>
          <p className="muted field-help lb-note">
            1st, 2nd and 3rd place in each category earn 3, 2 and 1 points. If points are tied, the most consistent client wins.
          </p>
        </>
      )}
      {sharing && <ShareLeaderboard board={{ categories, overall }} month={month} finished={!current} onClose={() => setSharing(false)} />}
      {choosing && <LeaderboardMembers onClose={() => setChoosing(false)} />}
    </section>
  );
}
