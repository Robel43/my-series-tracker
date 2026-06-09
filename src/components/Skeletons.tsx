import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Skeleton row matching a WatchList card while data loads. */
export function WatchListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading entries">
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="border-0 shadow-sm">
          <div className="flex items-center gap-3 p-3">
            <Skeleton className="h-14 w-10 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-3/5" />
              <Skeleton className="h-2.5 w-2/5" />
              <Skeleton className="h-1.5 w-full" />
            </div>
            <Skeleton className="h-8 w-8 rounded-md shrink-0" />
          </div>
        </Card>
      ))}
    </div>
  );
}

/** Poster-grid skeleton for Completed / Collections pages. */
export function PosterGridSkeleton({ count = 6, className }: { count?: number; className?: string }) {
  return (
    <div className={cn('grid grid-cols-3 gap-3', className)} aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="aspect-[2/3] w-full rounded-xl" />
          <Skeleton className="h-3 w-4/5" />
          <Skeleton className="h-2 w-2/5" />
        </div>
      ))}
    </div>
  );
}

/** Dashboard skeleton: header, stats row, and a couple of section blocks. */
export function DashboardSkeleton() {
  return (
    <div className="px-4 pt-4 pb-24 space-y-4" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-7 w-2/5" />
        <Skeleton className="h-3 w-3/5" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-32 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}