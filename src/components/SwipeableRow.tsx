import { useRef, useState, type ReactNode, type PointerEvent } from 'react';
import { cn } from '@/lib/utils';

interface SwipeableRowProps {
  children: ReactNode;
  /** Fired when user swipes right past the threshold. */
  onSwipeRight?: () => void;
  /** Background revealed under the row while swiping right. */
  rightAction?: ReactNode;
  /** Optional left-swipe action (e.g. delete). */
  onSwipeLeft?: () => void;
  leftAction?: ReactNode;
  disabled?: boolean;
  className?: string;
  threshold?: number;
}

/**
 * Lightweight touch/pointer based swipeable row. Pure DOM, no dependencies.
 * - Tracks horizontal drag, ignores predominantly-vertical scrolls.
 * - Snaps back unless drag exceeds `threshold` (default 80px), in which
 *   case the matching action fires and the row animates back.
 */
export function SwipeableRow({
  children,
  onSwipeRight,
  rightAction,
  onSwipeLeft,
  leftAction,
  disabled = false,
  className,
  threshold = 80,
}: SwipeableRowProps) {
  const [dx, setDx] = useState(0);
  const [animating, setAnimating] = useState(false);
  const start = useRef<{ x: number; y: number; locked: boolean | 'h' | 'v' } | null>(null);

  const reset = () => {
    setAnimating(true);
    setDx(0);
    window.setTimeout(() => setAnimating(false), 180);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.pointerType === 'mouse') return; // mobile-first; ignore mouse
    start.current = { x: e.clientX, y: e.clientY, locked: false };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current || disabled) return;
    const ddx = e.clientX - start.current.x;
    const ddy = e.clientY - start.current.y;
    if (!start.current.locked) {
      if (Math.abs(ddx) < 8 && Math.abs(ddy) < 8) return;
      start.current.locked = Math.abs(ddx) > Math.abs(ddy) ? 'h' : 'v';
    }
    if (start.current.locked !== 'h') return;
    // Clamp to a friendly elastic range.
    let next = ddx;
    if (!onSwipeRight && next > 0) next = 0;
    if (!onSwipeLeft && next < 0) next = 0;
    setDx(Math.max(-160, Math.min(160, next)));
  };

  const onPointerEnd = () => {
    if (!start.current) return;
    const finalDx = dx;
    start.current = null;
    if (finalDx >= threshold && onSwipeRight) {
      onSwipeRight();
    } else if (finalDx <= -threshold && onSwipeLeft) {
      onSwipeLeft();
    }
    reset();
  };

  const showRight = dx > 4 && rightAction;
  const showLeft = dx < -4 && leftAction;

  return (
    <div className={cn('relative overflow-hidden rounded-xl', className)}>
      {showRight && (
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center justify-start pl-4 text-primary-foreground"
             style={{ width: Math.min(dx, 160) }}>
          {rightAction}
        </div>
      )}
      {showLeft && (
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center justify-end pr-4 text-primary-foreground"
             style={{ width: Math.min(-dx, 160) }}>
          {leftAction}
        </div>
      )}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        style={{
          transform: `translateX(${dx}px)`,
          transition: animating ? 'transform 180ms ease-out' : 'none',
          touchAction: 'pan-y',
        }}
      >
        {children}
      </div>
    </div>
  );
}