import { useEffect, useId, useState } from 'react';
import { formatNumber, parseNumber } from '../lib/format';

interface Props {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step: number;
  min?: number;
  suffix?: string;
  format?: (n: number) => string;
  parse?: (text: string) => number | null;
  inputMode?: 'decimal' | 'numeric' | 'text';
  /** Keep the label for screen readers but don't show it (compact rows). */
  hideLabel?: boolean;
  /** Small unit shown after the number, e.g. "lb" (compact rows). */
  unit?: string;
}

/**
 * [ − ] [ 135 ] [ + ] control. The buttons change the value by `step`; tapping
 * the number lets you type any exact value (e.g. 142).
 */
export function Stepper({
  label,
  value,
  onChange,
  step,
  min = 0,
  suffix,
  format = formatNumber,
  parse = parseNumber,
  inputMode = 'decimal',
  hideLabel = false,
  unit,
}: Props) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null); // text while typing

  // If the value changes from outside while not typing, show the new value.
  useEffect(() => setDraft(null), [value]);

  function commit() {
    if (draft === null) return;
    const parsed = parse(draft);
    if (parsed !== null) onChange(Math.max(min, parsed));
    setDraft(null);
  }

  const round = (n: number) => Math.round(n * 100) / 100;

  return (
    <div className={`stepper ${hideLabel ? 'stepper-compact' : ''}`}>
      <label htmlFor={id} className={hideLabel ? 'visually-hidden' : 'stepper-label'}>
        {label}
        {suffix && <span className="stepper-suffix"> ({suffix})</span>}
      </label>
      <div className="stepper-row">
        <button
          type="button"
          className="stepper-btn"
          aria-label={`Decrease ${label}`}
          onClick={() => onChange(Math.max(min, round(value - step)))}
          disabled={value <= min}
        >
          −
        </button>
        <div className="stepper-value">
          <input
            id={id}
            value={draft ?? format(value)}
            inputMode={inputMode}
            onFocus={(e) => {
              setDraft(format(value));
              e.target.select();
            }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                (e.target as HTMLInputElement).blur();
              }
            }}
          />
          {unit && <span className="stepper-unit">{unit}</span>}
        </div>
        <button
          type="button"
          className="stepper-btn"
          aria-label={`Increase ${label}`}
          onClick={() => onChange(round(value + step))}
        >
          +
        </button>
      </div>
    </div>
  );
}
