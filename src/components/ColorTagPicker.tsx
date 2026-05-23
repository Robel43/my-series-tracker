import { ENTRY_COLORS } from '@/db/database';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  value?: string;
  onChange: (key: string) => void;
}

export function ColorTagPicker({ value, onChange }: Props) {
  const current = value || 'none';
  return (
    <div className="flex flex-wrap gap-2">
      {ENTRY_COLORS.map((c) => {
        const selected = current === c.key;
        const isNone = c.key === 'none';
        return (
          <button
            key={c.key}
            type="button"
            onClick={() => onChange(c.key)}
            aria-label={c.label}
            title={c.label}
            className={cn(
              'relative h-8 w-8 rounded-full transition-transform active:scale-95',
              selected && 'ring-2 ring-offset-2 ring-offset-background ring-primary',
              isNone && 'border border-dashed border-border'
            )}
            style={
              isNone
                ? undefined
                : { backgroundColor: `hsl(${c.hsl})` }
            }
          >
            {selected && (
              <Check
                className={cn(
                  'absolute inset-0 m-auto h-4 w-4',
                  isNone ? 'text-foreground' : 'text-white'
                )}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
