import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sparkles, Plus, SkipForward, FolderHeart, Search } from 'lucide-react';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'st-tour-seen';

export function hasSeenTour(): boolean {
  return localStorage.getItem(STORAGE_KEY) === 'true';
}
export function markTourSeen(): void {
  localStorage.setItem(STORAGE_KEY, 'true');
}

interface TourStep {
  icon: React.ElementType;
  title: string;
  body: string;
  tone: string;
}

const STEPS: TourStep[] = [
  {
    icon: Plus,
    title: 'Add anything you watch',
    body: 'Tap the + tab to log a movie or series. Add a cover, rating, and tags — everything stays on your device.',
    tone: 'bg-primary/10 text-primary',
  },
  {
    icon: SkipForward,
    title: 'Swipe to bump an episode',
    body: 'On the Watch List, swipe a series card right to log +1 episode. Seasons roll over automatically.',
    tone: 'bg-emerald-500/10 text-emerald-500',
  },
  {
    icon: FolderHeart,
    title: 'Organize with collections',
    body: 'Group titles into custom collections like "Comfort rewatches" or "Date night picks" from Settings.',
    tone: 'bg-violet-500/10 text-violet-500',
  },
  {
    icon: Search,
    title: 'Search forgives typos',
    body: 'The Watch List uses fuzzy search — "brkng bad" still finds Breaking Bad. Try it any time.',
    tone: 'bg-amber-500/10 text-amber-500',
  },
];

export default function FeatureTour({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const Icon = step.icon;
  const last = i === STEPS.length - 1;

  // Lock background scroll while open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const finish = () => {
    markTourSeen();
    onDone();
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm safe-x safe-bottom">
      <div className="w-full max-w-md mx-auto rounded-t-3xl sm:rounded-3xl bg-card p-6 shadow-2xl border border-border/60">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Quick tour
          </div>
          <button
            onClick={finish}
            className="text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Skip
          </button>
        </div>

        <div className={cn('flex h-14 w-14 items-center justify-center rounded-2xl mb-4', step.tone)}>
          <Icon className="h-7 w-7" />
        </div>
        <h3 className="text-lg font-bold tracking-tight mb-1.5">{step.title}</h3>
        <p className="text-sm text-muted-foreground leading-relaxed mb-5">{step.body}</p>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            {STEPS.map((_, idx) => (
              <span
                key={idx}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  idx === i ? 'w-5 bg-primary' : 'w-1.5 bg-muted'
                )}
              />
            ))}
          </div>
          <Button
            size="sm"
            onClick={() => (last ? finish() : setI(i + 1))}
            className="px-5"
          >
            {last ? 'Got it' : 'Next'}
          </Button>
        </div>
      </div>
    </div>
  );
}