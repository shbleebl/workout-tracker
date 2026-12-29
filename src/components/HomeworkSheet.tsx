import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Homework, HomeworkKind } from '../db/db';
import { addHomework, deleteHomework, stopHomework, updateHomework } from '../db/homework';
import { dateKey } from '../db/today';
import { kindLabels, WEEKDAYS } from '../lib/homeworkDays';
import { ConfirmSheet, Sheet } from './Sheet';

const FOOD_TITLE = 'Track food';
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const examples: Record<HomeworkKind, string> = {
  exercise: 'e.g. Core circuit',
  cardio: 'e.g. Walk 20 min',
  food: 'e.g. Track food',
  other: 'e.g. Stretch 10 min',
};

/** Adds or edits homework, or records something extra the client already did. */
export function HomeworkSheet({
  clientId,
  day,
  homework,
  extra = false,
  onClose,
}: {
  clientId: string;
  day: string;
  homework?: Homework;
  extra?: boolean;
  onClose: () => void;
}) {
  const today = dateKey();
  const isExtra = homework?.extra ?? extra;
  const [kind, setKind] = useState<HomeworkKind>(homework?.kind ?? 'exercise');
  const [title, setTitle] = useState(homework?.title ?? '');
  const [details, setDetails] = useState(homework?.details ?? '');
  const [repeats, setRepeats] = useState(homework ? homework.weekdays.length > 0 : false);
  const [weekdays, setWeekdays] = useState<number[]>(homework?.weekdays ?? []);
  const [startDate, setStartDate] = useState(homework?.startDate ?? day);
  const [endDate, setEndDate] = useState(homework?.endDate ?? '');
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');

  function pickKind(k: HomeworkKind) {
    setKind(k);
    if (homework) return;
    // Food tracking is nearly always the same: fill it in, ready to save.
    if (k === 'food' && !title.trim()) {
      setTitle(FOOD_TITLE);
      if (!isExtra) {
        setRepeats(true);
        setWeekdays(EVERY_DAY);
      }
    } else if (k !== 'food' && title === FOOD_TITLE) setTitle('');
  }

  async function save() {
    try {
      if (repeats && weekdays.length === 0) throw new Error('Pick at least one day of the week');
      if (isExtra && startDate > today) throw new Error('Extra work is something already done, so pick today or earlier');
      const input = { kind, title, details, startDate, endDate: endDate || null, weekdays: repeats ? weekdays : [] };
      if (homework) await updateHomework(homework.id, input);
      else await addHomework(clientId, input, isExtra);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // Drawn outside the page's tree because it can open on top of another window (the calendar during a session).
  return createPortal(
    confirming && homework ? (
      <ConfirmSheet
        title={`Delete “${homework.title}”?`}
        message={
          homework.weekdays.length
            ? 'It goes from every day on the calendar, including days already ticked. To keep the past days, use “Stop from today” instead.'
            : 'It is taken off the calendar.'
        }
        confirmLabel="Delete"
        onCancel={() => setConfirming(false)}
        onConfirm={async () => {
          await deleteHomework(homework.id);
          onClose();
        }}
      />
    ) : (
      <Sheet title={homework ? 'Edit homework' : isExtra ? 'Something extra they did' : 'Add homework'} wide onCancel={onClose} onSubmit={save}>
        <div className="segmented" role="radiogroup" aria-label="Type">
          {(Object.keys(kindLabels) as HomeworkKind[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'selected' : ''} onClick={() => pickKind(k)}>
              {kindLabels[k]}
            </button>
          ))}
        </div>
        <label className="field">
          <span>{isExtra ? 'What they did' : 'What to do'}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={examples[kind]} autoComplete="off" />
        </label>
        <label className="field">
          <span>Details (optional)</span>
          <textarea
            rows={2}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={kind === 'exercise' ? 'One exercise per line, e.g. Plank 3 × 45 s' : ''}
          />
        </label>

        {!homework && !isExtra && (
          <div className="segmented" role="radiogroup" aria-label="How often">
            <button type="button" role="radio" aria-checked={!repeats} className={repeats ? '' : 'selected'} onClick={() => setRepeats(false)}>
              One day
            </button>
            <button type="button" role="radio" aria-checked={repeats} className={repeats ? 'selected' : ''} onClick={() => setRepeats(true)}>
              Repeats weekly
            </button>
          </div>
        )}
        {repeats && (
          <div className="field">
            <div className="hw-days" role="group" aria-label="Days of the week">
              <button type="button" className="btn" aria-pressed={weekdays.length === 7} onClick={() => setWeekdays(weekdays.length === 7 ? [] : EVERY_DAY)}>
                Every day
              </button>
              {WEEKDAYS.map((name, d) => (
                <button
                  key={name}
                  type="button"
                  className="btn"
                  aria-pressed={weekdays.includes(d)}
                  onClick={() => setWeekdays(weekdays.includes(d) ? weekdays.filter((x) => x !== d) : [...weekdays, d].sort())}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="hw-dates">
          {!(homework && repeats) && (
            <label className="field">
              <span>{repeats ? 'First day' : 'Date'}</span>
              <input type="date" value={startDate} max={isExtra ? today : undefined} onChange={(e) => setStartDate(e.target.value)} />
            </label>
          )}
          {repeats && (
            <label className="field">
              <span>Last day (optional)</span>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </label>
          )}
        </div>
        {homework && repeats && <p className="muted field-help">Changing the days of the week applies from today. Past days stay as they were.</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet-actions hw-actions">
          {homework && (
            <button type="button" className="btn btn-danger-outline" onClick={() => setConfirming(true)}>
              Delete
            </button>
          )}
          {homework && repeats && homework.startDate < today && (!homework.endDate || homework.endDate >= today) && (
            <button
              type="button"
              className="btn"
              onClick={async () => {
                await stopHomework(homework.id);
                onClose();
              }}
            >
              Stop from today
            </button>
          )}
          <button type="button" className="btn push-right" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save
          </button>
        </div>
      </Sheet>
    ),
    document.body,
  );
}
