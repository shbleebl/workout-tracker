import { useId, type ReactNode } from 'react';

/** A ring filled in the scheme's main colours. Decoration only: say the number in words too. */
export function Ring({ fraction, size, thickness = 12, children }: { fraction: number; size: number; thickness?: number; children?: ReactNode }) {
  const id = useId();
  const r = (size - thickness) / 2;
  const around = 2 * Math.PI * r;
  const c = size / 2;
  const filled = Math.min(1, Math.max(0, fraction)) * around;
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--hot-1)' }} />
          <stop offset="1" style={{ stopColor: 'var(--hot-2)' }} />
        </linearGradient>
      </defs>
      <circle cx={c} cy={c} r={r} fill="none" stroke="var(--well)" strokeWidth={thickness} />
      {filled > 0 && (
        <circle
          cx={c}
          cy={c}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${around}`}
          transform={`rotate(-90 ${c} ${c})`}
        />
      )}
      {children}
    </svg>
  );
}
