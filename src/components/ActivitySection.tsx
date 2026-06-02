import { useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Flame, CalendarDays } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Entry } from '@/db/database';
import { buildActivityMap, computeStreaks, buildHeatmap } from '@/lib/activity';

const MONTH_LABELS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const WEEKDAY_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

function intensityClass(count: number, outOfRange: boolean): string {
  if (outOfRange) return 'bg-transparent';
  if (count === 0) return 'bg-secondary/60';
  if (count === 1) return 'bg-primary/30';
  if (count === 2) return 'bg-primary/55';
  if (count <= 4) return 'bg-primary/80';
  return 'bg-primary';
}

export function ActivitySection({ entries }: { entries: Entry[] }) {
  const { current, longest, grid, total, totalDays } = useMemo(() => {
    const map = buildActivityMap(entries);
    const streaks = computeStreaks(map);
    const grid = buildHeatmap(map, 22);
    let total = 0;
    let totalDays = 0;
    for (const v of map.values()) { total += v; totalDays++; }
    return { current: streaks.current, longest: streaks.longest, grid, total, totalDays };
  }, [entries]);

  // Month labels — one per week column, blank unless this column starts a new month.
  const monthRow = grid.map((week, i) => {
    const first = week[0].date;
    const prev = i > 0 ? grid[i - 1][0].date : null;
    if (!prev || first.getMonth() !== prev.getMonth()) {
      return MONTH_LABELS[first.getMonth()];
    }
    return '';
  });

  return (
    <div>
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Activity</h2>
      <Card className="border-0 shadow-sm">
        <CardContent className="p-4 space-y-4">
          {/* Streak stats */}
          <div className="grid grid-cols-3 gap-2">
            <StatTile
              icon={<Flame className="h-3.5 w-3.5" />}
              label="Current streak"
              value={current}
              suffix={current === 1 ? 'day' : 'days'}
              accent="text-orange-500 bg-orange-500/10"
            />
            <StatTile
              icon={<Flame className="h-3.5 w-3.5" />}
              label="Longest streak"
              value={longest}
              suffix={longest === 1 ? 'day' : 'days'}
              accent="text-primary bg-primary/10"
            />
            <StatTile
              icon={<CalendarDays className="h-3.5 w-3.5" />}
              label="Active days"
              value={totalDays}
              suffix={totalDays === 1 ? 'day' : 'days'}
              accent="text-emerald-500 bg-emerald-500/10"
            />
          </div>

          {/* Heatmap */}
          <div className="overflow-x-auto -mx-1 px-1">
            <div className="inline-flex flex-col gap-1 min-w-full">
              {/* Month row */}
              <div className="flex gap-[3px] pl-7">
                {monthRow.map((m, i) => (
                  <div key={i} className="w-[10px] text-[9px] text-muted-foreground leading-none">
                    {m}
                  </div>
                ))}
              </div>
              {/* Grid + weekday labels */}
              <div className="flex gap-1">
                <div className="flex flex-col gap-[3px] pr-1">
                  {WEEKDAY_LABELS.map((w, i) => (
                    <div key={i} className="h-[10px] text-[9px] text-muted-foreground leading-[10px]">
                      {w}
                    </div>
                  ))}
                </div>
                <div className="flex gap-[3px]">
                  {grid.map((week, wi) => (
                    <div key={wi} className="flex flex-col gap-[3px]">
                      {week.map((cell, di) => (
                        <div
                          key={di}
                          title={cell.outOfRange ? '' : `${cell.key} · ${cell.count} action${cell.count === 1 ? '' : 's'}`}
                          className={cn('h-[10px] w-[10px] rounded-[2px]', intensityClass(cell.count, cell.outOfRange))}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Legend */}
          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
            <span>{total} actions logged</span>
            <div className="flex items-center gap-1">
              <span>Less</span>
              <div className="h-[10px] w-[10px] rounded-[2px] bg-secondary/60" />
              <div className="h-[10px] w-[10px] rounded-[2px] bg-primary/30" />
              <div className="h-[10px] w-[10px] rounded-[2px] bg-primary/55" />
              <div className="h-[10px] w-[10px] rounded-[2px] bg-primary/80" />
              <div className="h-[10px] w-[10px] rounded-[2px] bg-primary" />
              <span>More</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatTile({
  icon, label, value, suffix, accent,
}: { icon: React.ReactNode; label: string; value: number; suffix: string; accent: string }) {
  return (
    <div className="rounded-xl bg-secondary/40 p-3">
      <div className={cn('flex h-6 w-6 items-center justify-center rounded-lg mb-1.5', accent)}>
        {icon}
      </div>
      <p className="text-lg font-bold tabular-nums leading-none">{value}</p>
      <p className="text-[10px] text-muted-foreground mt-0.5">{suffix} · {label}</p>
    </div>
  );
}