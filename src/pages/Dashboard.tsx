import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/database';
import { Card, CardContent } from '@/components/ui/card';
import { Film, Tv, Star, Eye } from 'lucide-react';

export default function Dashboard() {
  const entries = useLiveQuery(() => db.entries.toArray()) ?? [];

  const totalMovies = entries.filter((e) => e.type === 'movie').length;
  const totalSeries = entries.filter((e) => e.type === 'series').length;
  const watching = entries.filter((e) => e.status === 'watching').length;
  const rated = entries.filter((e) => e.rating > 0);
  const avgRating = rated.length
    ? (rated.reduce((s, e) => s + e.rating, 0) / rated.length).toFixed(1)
    : '—';

  const stats = [
    { label: 'Movies', value: totalMovies, icon: Film, color: 'text-blue-500 bg-blue-500/10' },
    { label: 'Series', value: totalSeries, icon: Tv, color: 'text-violet-500 bg-violet-500/10' },
    { label: 'Avg Rating', value: avgRating, icon: Star, color: 'text-amber-500 bg-amber-500/10' },
    { label: 'Watching', value: watching, icon: Eye, color: 'text-emerald-500 bg-emerald-500/10' },
  ];

  const recentlyAdded = [...entries]
    .sort((a, b) => new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime())
    .slice(0, 5);

  return (
    <div className="px-4 pb-24 pt-6">
      <h1 className="text-2xl font-bold mb-1">SeriesTracker</h1>
      <p className="text-muted-foreground text-sm mb-6">Your entertainment hub</p>

      <div className="grid grid-cols-2 gap-3 mb-8">
        {stats.map((s) => (
          <Card key={s.label} className="border-0 shadow-sm">
            <CardContent className="flex items-center gap-3 p-4">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${s.color}`}>
                <s.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold leading-none">{s.value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {recentlyAdded.length > 0 && (
        <>
          <h2 className="text-lg font-semibold mb-3">Recently Added</h2>
          <div className="space-y-2">
            {recentlyAdded.map((entry) => (
              <Card key={entry.id} className="border-0 shadow-sm">
                <CardContent className="flex items-center justify-between p-3">
                  <div className="flex items-center gap-3">
                    <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${entry.type === 'movie' ? 'bg-blue-500/10 text-blue-500' : 'bg-violet-500/10 text-violet-500'}`}>
                      {entry.type === 'movie' ? <Film className="h-4 w-4" /> : <Tv className="h-4 w-4" />}
                    </div>
                    <div>
                      <p className="text-sm font-medium leading-tight">{entry.title}</p>
                      <p className="text-xs text-muted-foreground capitalize">{entry.type}</p>
                    </div>
                  </div>
                  {entry.rating > 0 && (
                    <div className="flex items-center gap-1 text-amber-500">
                      <Star className="h-3 w-3 fill-current" />
                      <span className="text-xs font-semibold">{entry.rating}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      {entries.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-4">
            <Film className="h-8 w-8 text-primary" />
          </div>
          <h2 className="text-lg font-semibold mb-1">No entries yet</h2>
          <p className="text-sm text-muted-foreground">Tap the + button to add your first movie or series</p>
        </div>
      )}
    </div>
  );
}
