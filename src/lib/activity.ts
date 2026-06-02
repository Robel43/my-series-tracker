import type { Entry } from '@/db/database';

// Build a local-time YYYY-MM-DD key for a date.
export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Collect all "logged" days from entries — each entry contributes its
// dateAdded, updatedAt (if different) and completedAt (if set). Soft-deleted
// entries still count (you did log that activity at the time).
export function buildActivityMap(entries: Entry[]): Map<string, number> {
  const map = new Map<string, number>();
  const bump = (d?: Date | string | null) => {
    if (!d) return;
    const date = d instanceof Date ? d : new Date(d);
    if (isNaN(date.getTime())) return;
    const k = dayKey(date);
    map.set(k, (map.get(k) || 0) + 1);
  };
  for (const e of entries) {
    bump(e.dateAdded);
    if (e.updatedAt && (!e.dateAdded || dayKey(new Date(e.updatedAt)) !== dayKey(new Date(e.dateAdded)))) {
      bump(e.updatedAt);
    }
    if (e.completedAt) bump(e.completedAt);
  }
  return map;
}

// Compute current and longest streak (consecutive days with ≥1 logged action).
// Current streak counts today if active, otherwise yesterday (so the streak
// doesn't break the moment midnight passes without a log yet today).
export function computeStreaks(map: Map<string, number>): { current: number; longest: number } {
  if (map.size === 0) return { current: 0, longest: 0 };

  const keys = Array.from(map.keys()).sort(); // ascending
  let longest = 1;
  let run = 1;
  for (let i = 1; i < keys.length; i++) {
    const prev = new Date(keys[i - 1] + 'T00:00:00');
    const cur = new Date(keys[i] + 'T00:00:00');
    const diff = Math.round((cur.getTime() - prev.getTime()) / 86400000);
    if (diff === 1) {
      run++;
      if (run > longest) longest = run;
    } else if (diff > 1) {
      run = 1;
    }
  }

  // Current streak: walk back from today.
  let current = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!map.has(dayKey(cursor))) {
    // No log today — try yesterday as the anchor so streak doesn't drop until
    // a full empty day passes.
    cursor.setDate(cursor.getDate() - 1);
    if (!map.has(dayKey(cursor))) return { current: 0, longest };
  }
  while (map.has(dayKey(cursor))) {
    current++;
    cursor.setDate(cursor.getDate() - 1);
  }

  return { current, longest };
}

// Build a heatmap grid of the last `weeks` weeks ending on today. Returns an
// array of weeks; each week is 7 cells (Sun..Sat) with date + count. Cells
// before the earliest day or after today are marked `outOfRange`.
export interface HeatmapCell {
  date: Date;
  key: string;
  count: number;
  outOfRange: boolean;
}

export function buildHeatmap(map: Map<string, number>, weeks = 22): HeatmapCell[][] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // End on the Saturday of the current week so columns align on weekday rows.
  const end = new Date(today);
  const daysToSat = 6 - end.getDay();
  end.setDate(end.getDate() + daysToSat);

  const start = new Date(end);
  start.setDate(end.getDate() - (weeks * 7 - 1));

  const cols: HeatmapCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      const cell = new Date(start);
      cell.setDate(start.getDate() + w * 7 + d);
      const key = dayKey(cell);
      col.push({
        date: cell,
        key,
        count: map.get(key) || 0,
        outOfRange: cell.getTime() > today.getTime(),
      });
    }
    cols.push(col);
  }
  return cols;
}