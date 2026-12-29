import type { DistanceUnit, ExerciseType, SetTarget, WeightMode } from '../db/db';

/** 45 -> "0:45", 90 -> "1:30", 3725 -> "1:02:05" */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Reads "1:30", "1:02:05" or a plain number of seconds like "90". */
export function parseDuration(text: string): number | null {
  const parts = text.trim().split(':');
  if (parts.some((p) => !/^\d+$/.test(p)) || parts.length > 3) return null;
  return parts.map(Number).reduce((total, n) => total * 60 + n, 0);
}

/** Drops pointless decimals: 135 -> "135", 2.5 -> "2.5", 0.25 -> "0.25" */
export function formatNumber(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function parseNumber(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null;
}

export const typeLabels: Record<ExerciseType, string> = {
  weight: 'Weight',
  bodyweight: 'Bodyweight',
  time: 'Time',
  distance: 'Distance',
};

export const unitLabels: Record<DistanceUnit, string> = { mi: 'mi', m: 'm' };

interface Targets {
  type: ExerciseType;
  sets: number;
  reps: number;
  weightMode: WeightMode;
  weightLb: number;
  weightLabel: string;
  seconds: number;
  distance: number;
  distanceUnit: DistanceUnit;
  setTargets?: SetTarget[];
}

/**
 * A one-line summary like "3 × 10 @ 135 lb". Inside a superset the rounds are
 * shown on the superset, so `withSets: false` leaves out the "3 × ".
 * With different values per set, each set is written out: "8 @ 135 lb, 6 @ 145 lb".
 */
export function formatTarget(t: Targets, { withSets = true } = {}): string {
  if (t.setTargets?.length) {
    const own = t.setTargets;
    return Array.from({ length: withSets ? t.sets : own.length }, (_, i) =>
      formatTarget({ ...t, ...(own[i] ?? own[own.length - 1]), setTargets: undefined }, { withSets: false }),
    ).join(', ');
  }
  const sets = withSets ? `${t.sets} × ` : '';
  switch (t.type) {
    case 'weight':
      return `${sets}${t.reps} @ ${t.weightMode === 'label' ? t.weightLabel : `${formatNumber(t.weightLb)} lb`}`;
    case 'bodyweight':
      return `${sets}${t.reps} reps`;
    case 'time':
      return `${sets}${formatDuration(t.seconds)}`;
    case 'distance':
      return `${sets}${formatNumber(t.distance)} ${unitLabels[t.distanceUnit]}`;
  }
}
