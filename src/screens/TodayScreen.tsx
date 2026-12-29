import { Fragment, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { DayClient } from '../db/db';
import { listClients } from '../db/clients';
import { listPrograms } from '../db/programs';
import { activeSession, startSession } from '../db/sessions';
import { addDays, addToDay, clearPastDays, dateKey, formatTime, isGroupRow, listDay, moveInDay, removeFromDay, setDayPeople, setTimes } from '../db/today';
import { Ring } from '../components/Ring';
import { Sheet } from '../components/Sheet';
import { AddGroupSheet, DayPeopleSheet, peopleSummary } from '../components/GroupSheets';
import { db } from '../db/db';
import { navigate, sessionRoute } from '../lib/route';
import { StartGroupSheet } from '../components/StartGroupSheet';
import { activeGroupSessionFor } from '../db/groupSessions';
import { dayStatus, findBreaks, finishBeforeStart, formatMinutes, toTime, type Break } from '../lib/daySchedule';

/** Today's date key. Changes at midnight (and when the app comes back after being away). */
function useTodayKey() {
  const [key, setKey] = useState(dateKey);
  useEffect(() => {
    const check = () => setKey(dateKey());
    const now = new Date();
    const msToMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
    const timer = setTimeout(check, msToMidnight + 1000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [key]);
  // Yesterday's list goes away once the day is over.
  useEffect(() => {
    void clearPastDays(key);
  }, [key]);
  return key;
}

/** Minutes since midnight, kept current while the screen is open. */
function useNowMinutes() {
  const read = () => new Date().getHours() * 60 + new Date().getMinutes();
  const [now, setNow] = useState(read);
  useEffect(() => {
    const tick = () => setNow(read());
    const timer = setInterval(tick, 5000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}

function longDate(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

function MoveButtons({ item, name, index, count }: { item: DayClient; name: string; index: number; count: number }) {
  return (
    <div className="day-move">
      <button className="btn btn-icon" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => moveInDay(item.id, -1)}>
        ▲
      </button>
      <button className="btn btn-icon" aria-label={`Move ${name} down`} disabled={index === count - 1} onClick={() => moveInDay(item.id, 1)}>
        ▼
      </button>
    </div>
  );
}

function TimeFields({ item, name }: { item: DayClient; name: string }) {
  return (
    <div className="day-times">
      <label className="time-field">
        <span>Start</span>
        <input type="time" aria-label={`${name} start time`} value={item.start} onChange={(e) => setTimes(item.id, { start: e.target.value })} />
      </label>
      <span className="muted" aria-hidden>
        –
      </span>
      <label className="time-field">
        <span>Finish</span>
        <input type="time" aria-label={`${name} finish time`} value={item.end} onChange={(e) => setTimes(item.id, { end: e.target.value })} />
      </label>
      {finishBeforeStart(item) && (
        <span className="time-warning" role="alert">
          Finish is before start. Check AM/PM.
        </span>
      )}
    </div>
  );
}

const RemoveButton = ({ item, name }: { item: DayClient; name: string }) => (
  <button className="btn btn-icon btn-remove" aria-label={`Remove ${name} from the list`} onClick={() => removeFromDay(item.id)}>
    ✕
  </button>
);

/** Start or Resume for a group. `label` names the group where the button stands apart from its row. */
function GroupAction({ item, name, label }: { item: DayClient; name: string; label?: string }) {
  const [starting, setStarting] = useState(false);
  const running = useLiveQuery(async () => (await activeGroupSessionFor(item.clientIds)) ?? null, [item.clientIds.join()]);
  const aria = (verb: string) => (label ? `${verb} ${label}` : undefined);
  return (
    <>
      {running ? (
        <button className="btn btn-primary day-action" aria-label={aria('Resume')} onClick={() => navigate({ name: 'group', id: running })}>
          Resume
        </button>
      ) : (
        <button className="btn btn-primary day-action" aria-label={aria('Start')} disabled={item.clientIds.length === 0} onClick={() => setStarting(true)}>
          Start
        </button>
      )}
      {starting && (
        <StartGroupSheet
          name={name}
          clientIds={item.clientIds}
          onCancel={() => setStarting(false)}
          onStarted={(id) => navigate({ name: 'group', id })}
        />
      )}
    </>
  );
}

/** Start (asking which program if there are several) or Resume for one client. */
function ClientAction({ clientId, name, label }: { clientId: string; name: string; label?: string }) {
  const active = useLiveQuery(async () => (await activeSession(clientId)) ?? null, [clientId]);
  const programs = useLiveQuery(() => listPrograms(clientId), [clientId]);
  const [choosing, setChoosing] = useState(false);
  const aria = (verb: string) => (label ? `${verb} ${label}` : undefined);

  async function start(programId: string) {
    const s = await startSession(clientId, programId);
    navigate({ name: 'session', clientId: clientId, sessionId: s.id });
  }

  return (
    <>
      {active ? (
        <button className="btn btn-primary day-action" aria-label={aria('Resume')} onClick={() => navigate(sessionRoute(active))}>
          Resume
        </button>
      ) : (
        <button
          className="btn btn-primary day-action"
          aria-label={aria('Start')}
          disabled={!programs || programs.length === 0}
          title={programs?.length === 0 ? 'This client has no programs yet' : undefined}
          onClick={() => (programs!.length === 1 ? start(programs![0].id) : setChoosing(true))}
        >
          Start
        </button>
      )}
      {choosing && programs && (
        <Sheet title={`Start a session for ${name}`} onCancel={() => setChoosing(false)}>
          <ul className="list">
            {programs.map((p) => (
              <li key={p.id}>
                <button type="button" className="list-row" onClick={() => start(p.id)}>
                  <span className="list-title">{p.name}</span>
                  <span className="list-sub">
                    {p.exerciseCount} exercise{p.exerciseCount === 1 ? '' : 's'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={() => setChoosing(false)}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}

const timeOf = (min: number) => formatTime(toTime(min));

/** "36 / min left", or "1:40 / hrs left" from an hour up. */
function TimeLeftRing({ left, total }: { left: number; total: number }) {
  const long = left >= 60;
  return (
    <Ring fraction={left / total} size={132} thickness={14}>
      <text x="66" y="72" textAnchor="middle" className="ring-big">
        {long ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : left}
      </text>
      <text x="66" y="91" textAnchor="middle" className="ring-small">
        {long ? 'hrs left' : 'min left'}
      </text>
    </Ring>
  );
}

/** Two cards above today's list: who's on now (or that you're free), and what comes next. */
function NowAndNext({ list, names }: { list: DayClient[]; names: Map<string, string> | undefined }) {
  const now = useNowMinutes();
  const status = dayStatus(list, now);
  if (!status) return null;
  const itemOf = (id: string) => list.find((x) => x.id === id)!;
  const nameOf = (item: DayClient) => (isGroupRow(item) ? item.name || 'Group' : (names?.get(item.clientIds[0]) ?? 'Unknown client'));
  const action = (item: DayClient) =>
    isGroupRow(item) ? (
      <GroupAction key={item.id} item={item} name={nameOf(item)} label={nameOf(item)} />
    ) : (
      <ClientAction key={item.id} clientId={item.clientIds[0]} name={nameOf(item)} label={nameOf(item)} />
    );

  if (status.kind === 'done') {
    return (
      <div className="now-next">
        <section className="now-card now-free" aria-label="Now">
          <span className="now-when">No more clients today</span>
          <strong className="now-title">Done for the day</strong>
        </section>
      </div>
    );
  }
  if (status.kind === 'free') {
    const next = itemOf(status.next.id);
    return (
      <div className="now-next">
        <section className="now-card now-free" aria-label="Now">
          <span className="now-when">
            {status.onBreak ? 'On a break' : 'Free'} until {timeOf(status.next.start)}
          </span>
          <span className="now-left">
            <strong className="now-big">{formatMinutes(status.next.start - now)}</strong> left
          </span>
        </section>
        <section className="now-card" aria-label="Next">
          <span className="now-when">
            Next, {timeOf(status.next.start)}
            {status.next.end !== null && ` – ${timeOf(status.next.end)}`}
          </span>
          <strong className="now-title">{nameOf(next)}</strong>
          <div className="now-foot">{action(next)}</div>
        </section>
      </div>
    );
  }
  const { current, nextBreak, dayEnds } = status;
  return (
    <div className={`now-next ${current.length === 1 ? 'now-next-one' : ''}`}>
      {current.map((slot) => {
        const item = itemOf(slot.id);
        return (
          <section key={slot.id} className="now-card now-client" aria-label="Now">
            {slot.end !== null && <TimeLeftRing left={slot.end - now} total={slot.end - slot.start} />}
            <div className="now-body">
              <span className="now-when">
                Now, {slot.end === null ? `from ${timeOf(slot.start)}` : `until ${timeOf(slot.end)}`}
              </span>
              <strong className="now-title">{nameOf(item)}</strong>
              {slot.end === null ? <span>No finish time</span> : <span className="visually-hidden">{formatMinutes(slot.end - now)} left</span>}
              {action(item)}
            </div>
          </section>
        );
      })}
      <section className="now-card now-free" aria-label="Next break">
        {nextBreak ? (
          <>
            <span className="now-when">Next break, {timeOf(nextBreak.start)}</span>
            <strong className="now-big">{formatMinutes(nextBreak.end - nextBreak.start)}</strong>
            <span>Back at {timeOf(nextBreak.end)}</span>
          </>
        ) : (
          <>
            <span className="now-when">No more breaks</span>
            <strong className="now-title">{dayEnds === null ? 'Last client' : `Done at ${timeOf(dayEnds)}`}</strong>
          </>
        )}
      </section>
    </div>
  );
}

function BreakRow({ gap }: { gap: Break }) {
  return (
    <li className="day-break">
      <span>
        Break, {timeOf(gap.start)} – {timeOf(gap.end)}
      </span>
      <strong>{formatMinutes(gap.end - gap.start)}</strong>
    </li>
  );
}

/** A group training together: one row, one time, one Start for everyone. */
function GroupRow({
  item,
  names,
  index,
  count,
  isToday,
}: {
  item: DayClient;
  names: Map<string, string> | undefined;
  index: number;
  count: number;
  isToday: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const name = item.name || 'Group';
  return (
    <li className="day-row day-group">
      <MoveButtons item={item} name={name} index={index} count={count} />
      <button className="day-name" aria-label={`Change who’s in ${name}`} onClick={() => setEditing(true)}>
        <span className="list-title">
          <span className="group-tag">Group</span> {name}
        </span>
        <span className="list-sub">
          {item.clientIds.length} {item.clientIds.length === 1 ? 'person' : 'people'} · {peopleSummary(item.clientIds, names)}
        </span>
      </button>
      <TimeFields item={item} name={name} />
      {isToday && <GroupAction item={item} name={name} />}
      <RemoveButton item={item} name={name} />
      {editing && (
        <DayPeopleSheet
          title={`Who’s in ${name}`}
          initial={item.clientIds}
          onCancel={() => setEditing(false)}
          onSave={async (ids) => {
            await setDayPeople(item.id, ids);
            setEditing(false);
          }}
        />
      )}
    </li>
  );
}

function DayRow({
  item,
  name,
  index,
  count,
  isToday,
}: {
  item: DayClient;
  name: string;
  index: number;
  count: number;
  isToday: boolean;
}) {
  const clientId = item.clientIds[0];
  const active = useLiveQuery(async () => (await activeSession(clientId)) ?? null, [clientId]);

  return (
    <li className="day-row">
      <MoveButtons item={item} name={name} index={index} count={count} />
      <button className="day-name" onClick={() => navigate({ name: 'client', id: clientId })}>
        <span className="list-title">{name}</span>
        {active && <span className="list-sub day-live">Session in progress</span>}
      </button>
      <TimeFields item={item} name={name} />
      {isToday && <ClientAction clientId={clientId} name={name} />}
      <RemoveButton item={item} name={name} />
    </li>
  );
}

function AddClientSheet({ date, onlist, onClose }: { date: string; onlist: Set<string>; onClose: () => void }) {
  const [search, setSearch] = useState('');
  const clients = useLiveQuery(() => listClients({ archived: false, search }), [search]);
  return (
    <Sheet title="Add client" onCancel={onClose} onSubmit={onClose}>
      <input
        className="search"
        type="search"
        placeholder="Search clients"
        aria-label="Search clients"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {clients && clients.length === 0 && (
        <p className="muted">{search ? 'No matching clients.' : 'No clients yet. Add them on the Clients tab.'}</p>
      )}
      <ul className="list pick-list">
        {clients?.map((c) => {
          const added = onlist.has(c.id);
          return (
            <li key={c.id}>
              <button type="button" className="list-row" disabled={added} onClick={() => addToDay(date, c.id)}>
                <span className="list-title">{c.name}</span>
                <span className="list-sub">{added ? '✓ On the list' : ''}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="sheet-actions">
        <button type="submit" className="btn btn-primary">
          Done
        </button>
      </div>
    </Sheet>
  );
}

export function TodayScreen() {
  const today = useTodayKey();
  const [which, setWhich] = useState<'today' | 'tomorrow'>('today');
  const date = which === 'today' ? today : addDays(today, 1);
  const list = useLiveQuery(() => listDay(date), [date]);
  const names = useLiveQuery(async () => new Map((await db.clients.toArray()).map((c) => [c.id, c.name])), []);
  const [adding, setAdding] = useState<'client' | 'group' | null>(null);
  const breaks = new Map(findBreaks(list ?? []).map((b) => [b.beforeId, b]));

  return (
    <section>
      <div className="screen-header">
        <div>
          <h1>{which === 'today' ? 'Today' : 'Tomorrow'}</h1>
          <p className="muted day-date">{longDate(date)}</p>
        </div>
        <div className="segmented day-switch" role="radiogroup" aria-label="Day">
          {(['today', 'tomorrow'] as const).map((w) => (
            <button
              key={w}
              type="button"
              role="radio"
              aria-checked={which === w}
              className={which === w ? 'selected' : ''}
              onClick={() => setWhich(w)}
            >
              {w === 'today' ? 'Today' : 'Tomorrow'}
            </button>
          ))}
        </div>
      </div>

      {list && list.length === 0 && (
        <p className="muted empty">
          {which === 'today' ? 'No clients on today’s list yet.' : 'Nothing planned for tomorrow yet.'}
        </p>
      )}
      {list && which === 'today' && <NowAndNext list={list} names={names} />}
      {list && list.length > 0 && (
        <ul className="list day-list">
          {list.map((item, i) => (
            <Fragment key={item.id}>
              {breaks.has(item.id) && <BreakRow gap={breaks.get(item.id)!} />}
              {isGroupRow(item) ? (
                <GroupRow item={item} names={names} index={i} count={list.length} isToday={which === 'today'} />
              ) : (
                <DayRow
                  item={item}
                  index={i}
                  count={list.length}
                  name={names?.get(item.clientIds[0]) ?? 'Unknown client'}
                  isToday={which === 'today'}
                />
              )}
            </Fragment>
          ))}
        </ul>
      )}

      <div className="add-row day-add">
        <button className={`btn ${list?.length === 0 ? 'btn-primary' : ''}`} onClick={() => setAdding('client')}>
          + Add client
        </button>
        <button className="btn" onClick={() => setAdding('group')}>
          + Add group
        </button>
      </div>

      {adding === 'client' && list && (
        <AddClientSheet
          date={date}
          onlist={new Set(list.filter((x) => !isGroupRow(x)).map((x) => x.clientIds[0]))}
          onClose={() => setAdding(null)}
        />
      )}
      {adding === 'group' && list && (
        <AddGroupSheet
          date={date}
          dayLabel={which === 'today' ? 'Today' : 'Tomorrow'}
          onList={new Set(list.flatMap((x) => (x.groupId ? [x.groupId] : [])))}
          names={names}
          onClose={() => setAdding(null)}
        />
      )}
    </section>
  );
}
