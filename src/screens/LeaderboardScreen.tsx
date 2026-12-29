import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { addDays, dateKey } from '../db/today';
import { LeaderboardMembers } from '../components/LeaderboardMembers';
import { ShareLeaderboard } from '../components/ShareLeaderboard';
import { addMonths, monthCells, monthOf, monthTitle } from '../lib/calendar';
import { buildLeaderboard, CATEGORIES } from '../lib/leaderboard';

/** Days into the next month when it's still normal to be recording last month's homework. */
const LATE_DAYS = 7;

function monthNote(month: string, today: string): string {
  if (month === monthOf(today)) {
    const left = monthCells(month).filter((d) => d && d > today).length;
    return left === 0 ? 'Last day' : `${left} day${left === 1 ? '' : 's'} left`;
  }
  return monthOf(addDays(today, -LATE_DAYS)) === month ? 'Still settling: late homework counts' : 'Finished';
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
            <span className="lb-label">{current ? 'Overall leader' : 'Overall winner'}</span>
            {leaders.length === 0 ? (
              <strong className="lb-leader">No points yet</strong>
            ) : (
              <strong className="lb-leader">
                <span>{leaders.map((p) => p.name).join(' & ')}</span>
                <span>{leaders[0].value} points</span>
              </strong>
            )}
            {rest.length > 0 && <span>{rest.map((p) => `${p.place}. ${p.name} ${p.value}`).join('  ·  ')}</span>}
          </section>

          <div className="lb-grid">
            {CATEGORIES.map((c) => (
              <section key={c.id} className="card lb-card" aria-label={c.title}>
                <h2>{c.title}</h2>
                <p className="muted lb-about">{c.about}</p>
                {categories[c.id].length === 0 ? (
                  <p className="muted lb-none">No results yet</p>
                ) : (
                  <ol className="lb-places">
                    {categories[c.id].map((p) => (
                      <li key={p.clientId} className={p.place === 1 ? 'lb-first' : ''}>
                        <span>
                          {p.place}. {p.name}
                        </span>
                        <span className="lb-value">{c.format(p.value)}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            ))}
          </div>
          <p className="muted field-help">
            1st, 2nd and 3rd place in each category earn 3, 2 and 1 points. If points are tied, the most consistent client wins.
          </p>
        </>
      )}
      {sharing && <ShareLeaderboard board={{ categories, overall }} month={month} finished={!current} onClose={() => setSharing(false)} />}
      {choosing && <LeaderboardMembers onClose={() => setChoosing(false)} />}
    </section>
  );
}
