import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

interface RatingDisplayProps {
  value: number;
  size?: 'sm' | 'md' | 'lg';
  showMax?: boolean;
  className?: string;
}

/**
 * Standardized rating display used across the app.
 * Renders nothing when value <= 0 so callers can drop it inline.
 */
export function RatingDisplay({ value, size = 'sm', showMax = false, className }: RatingDisplayProps) {
  if (!value || value <= 0) return null;

  const iconSize = size === 'lg' ? 'h-4 w-4' : size === 'md' ? 'h-3.5 w-3.5' : 'h-3 w-3';
  const textSize = size === 'lg' ? 'text-base' : size === 'md' ? 'text-xs' : 'text-[11px]';

  return (
    <span className={cn('inline-flex items-center gap-1 text-amber-500 tabular-nums', className)}>
      <Star className={cn(iconSize, 'fill-current')} />
      <span className={cn(textSize, 'font-bold leading-none')}>{value}</span>
      {showMax && <span className="text-[10px] text-muted-foreground font-normal leading-none">/10</span>}
    </span>
  );
}