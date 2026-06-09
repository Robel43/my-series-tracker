import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Inline SVG line-art illustrations for empty states.
 * Uses `currentColor` strokes so they recolor naturally for light/dark/OLED.
 * Kept intentionally light (≈1.5-2KB total) and dependency-free.
 */
export type EmptyIllustration =
  | 'library'
  | 'search'
  | 'collections'
  | 'completed'
  | 'trash'
  | 'sparkle';

function Illustration({ kind, className }: { kind: EmptyIllustration; className?: string }) {
  const common = {
    className: cn('text-primary/70', className),
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    viewBox: '0 0 120 120',
  };
  switch (kind) {
    case 'library':
      return (
        <svg {...common} aria-hidden="true">
          <rect x="22" y="30" width="22" height="60" rx="3" />
          <rect x="50" y="22" width="22" height="68" rx="3" />
          <rect x="78" y="40" width="22" height="50" rx="3" transform="rotate(8 89 65)" />
          <line x1="27" y1="42" x2="39" y2="42" />
          <line x1="27" y1="50" x2="39" y2="50" />
          <circle cx="61" cy="80" r="2" fill="currentColor" />
        </svg>
      );
    case 'search':
      return (
        <svg {...common} aria-hidden="true">
          <circle cx="52" cy="52" r="24" />
          <line x1="70" y1="70" x2="92" y2="92" />
          <line x1="44" y1="52" x2="60" y2="52" strokeDasharray="2 4" />
        </svg>
      );
    case 'collections':
      return (
        <svg {...common} aria-hidden="true">
          <path d="M20 38 h36 l6 8 h38 v44 a4 4 0 0 1 -4 4 h-72 a4 4 0 0 1 -4 -4 z" />
          <path d="M28 50 h64" opacity="0.5" />
          <path d="M44 24 h32 v10" opacity="0.7" />
        </svg>
      );
    case 'completed':
      return (
        <svg {...common} aria-hidden="true">
          <circle cx="60" cy="60" r="32" />
          <path d="M46 62 l10 10 l20 -24" />
          <path d="M28 30 l4 4 M92 30 l-4 4 M28 90 l4 -4 M92 90 l-4 -4" opacity="0.4" />
        </svg>
      );
    case 'trash':
      return (
        <svg {...common} aria-hidden="true">
          <path d="M30 38 h60" />
          <path d="M48 30 h24 a4 4 0 0 1 4 4 v4 h-32 v-4 a4 4 0 0 1 4 -4 z" />
          <path d="M36 42 l4 48 a4 4 0 0 0 4 4 h32 a4 4 0 0 0 4 -4 l4 -48" />
          <line x1="52" y1="54" x2="52" y2="84" opacity="0.6" />
          <line x1="60" y1="54" x2="60" y2="84" opacity="0.6" />
          <line x1="68" y1="54" x2="68" y2="84" opacity="0.6" />
        </svg>
      );
    case 'sparkle':
      return (
        <svg {...common} aria-hidden="true">
          <path d="M60 24 l6 18 l18 6 l-18 6 l-6 18 l-6 -18 l-18 -6 l18 -6 z" />
          <path d="M92 70 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3 z" opacity="0.6" />
          <path d="M28 82 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2 z" opacity="0.5" />
        </svg>
      );
  }
}

export interface EmptyStateProps {
  illustration: EmptyIllustration;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  illustration,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        compact ? 'py-8' : 'py-14',
        className,
      )}
    >
      <Illustration
        kind={illustration}
        className={cn('mb-4', compact ? 'h-16 w-16' : 'h-24 w-24')}
      />
      <p className="text-sm font-semibold mb-1">{title}</p>
      {description && (
        <p className="text-xs text-muted-foreground max-w-[18rem] mb-4 leading-relaxed">
          {description}
        </p>
      )}
      {action}
    </div>
  );
}