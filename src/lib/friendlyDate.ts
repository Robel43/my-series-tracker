import { differenceInCalendarDays, format, isPast } from 'date-fns';

/**
 * Human-friendly date label for upcoming/recent dates.
 * Falls back to "MMM d, yyyy" for far-away dates.
 */
export function friendlyDate(input: Date | string | number): string {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const days = differenceInCalendarDays(d, new Date());

  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  if (days > 1 && days <= 7) return `In ${days} days`;
  if (days < -1 && days >= -7) return `${Math.abs(days)} days ago`;
  return format(d, 'MMM d, yyyy');
}

/** Short variant: same as friendlyDate but always falls back to short date. */
export function shortFriendlyDate(input: Date | string | number): string {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const days = differenceInCalendarDays(d, new Date());
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days > 1 && days <= 7) return `In ${days}d`;
  return format(d, 'MMM d');
}
