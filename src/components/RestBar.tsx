import { useEffect, useRef, useState } from 'react';
import { formatDuration, parseDuration } from '../lib/format';
import { Stepper } from './Stepper';

const presets = [30, 60, 90, 120, 180];

/** Plays three short beeps. The AudioContext must have been started by a tap. */
function beep(ctx: AudioContext | null) {
  if (!ctx) return;
  for (let i = 0; i < 3; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.3;
    osc.connect(gain).connect(ctx.destination);
    const t = ctx.currentTime + i * 0.35;
    osc.start(t);
    osc.stop(t + 0.2);
  }
}

/**
 * The rest timer along the bottom of the session screen. It only starts when
 * Rest is tapped. It counts toward a fixed end time, so it stays correct even
 * if the iPad switches apps, and it survives a reload of the page.
 */
export function RestBar({
  sessionId,
  suggested,
}: {
  sessionId: string;
  /** Time to offer next, e.g. the default rest of the exercise just ticked. `key` changes on every tick. */
  suggested: { seconds: number; key: number };
}) {
  const storageKey = `rest-end:${sessionId}`;
  const [duration, setDuration] = useState(90);
  const [endAt, setEndAt] = useState<number | null>(() => {
    const saved = Number(sessionStorage.getItem(storageKey));
    return saved > Date.now() ? saved : null;
  });
  const [total, setTotal] = useState(duration);
  const [now, setNow] = useState(Date.now());
  const [ringing, setRinging] = useState(false);
  const audio = useRef<AudioContext | null>(null);

  // Offer the suggested time when a set is ticked off (unless already resting).
  useEffect(() => {
    if (suggested.seconds > 0 && endAt === null) setDuration(suggested.seconds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggested.key]);

  useEffect(() => {
    if (endAt === null) return;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= endAt) {
        setEndAt(null);
        sessionStorage.removeItem(storageKey);
        setRinging(true);
        beep(audio.current);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [endAt, storageKey]);

  function start() {
    // Creating the sound player during the tap lets iPad Safari play the beep later.
    if (!audio.current && typeof AudioContext !== 'undefined') audio.current = new AudioContext();
    void audio.current?.resume();
    const end = Date.now() + duration * 1000;
    setTotal(duration);
    setNow(Date.now());
    setEndAt(end);
    setRinging(false);
    sessionStorage.setItem(storageKey, String(end));
  }

  function adjust(delta: number) {
    if (endAt === null) return;
    const end = Math.max(Date.now() + 1000, endAt + delta * 1000);
    setTotal((t) => Math.max(1, t + delta));
    setEndAt(end);
    sessionStorage.setItem(storageKey, String(end));
  }

  function stop() {
    setEndAt(null);
    sessionStorage.removeItem(storageKey);
  }

  if (ringing) {
    return (
      <div className="rest-bar rest-ringing" role="alert">
        <span className="rest-big">Rest over</span>
        <button className="btn btn-primary rest-main" onClick={() => setRinging(false)}>
          OK
        </button>
      </div>
    );
  }

  if (endAt !== null) {
    const left = Math.max(0, Math.ceil((endAt - now) / 1000));
    const pct = total > 0 ? Math.min(100, (left / total) * 100) : 0;
    return (
      <div className="rest-bar rest-running" role="timer" aria-label="Rest timer">
        <div className="rest-progress" style={{ width: `${pct}%` }} />
        <span className="rest-big">{formatDuration(left)}</span>
        <button className="btn" onClick={() => adjust(-15)}>
          −15s
        </button>
        <button className="btn" onClick={() => adjust(15)}>
          +15s
        </button>
        <button className="btn btn-danger-outline" onClick={stop}>
          Stop
        </button>
      </div>
    );
  }

  return (
    <div className="rest-bar">
      <div className="rest-presets">
        {presets.map((p) => (
          <button key={p} className={`btn rest-chip ${p === duration ? 'selected' : ''}`} onClick={() => setDuration(p)}>
            {formatDuration(p)}
          </button>
        ))}
      </div>
      <div className="rest-time">
        <Stepper
          label="Rest time"
          hideLabel
          value={duration}
          step={15}
          min={5}
          format={formatDuration}
          parse={parseDuration}
          inputMode="text"
          onChange={setDuration}
        />
      </div>
      <button className="btn btn-primary rest-main" onClick={start}>
        Rest {formatDuration(duration)}
      </button>
    </div>
  );
}
