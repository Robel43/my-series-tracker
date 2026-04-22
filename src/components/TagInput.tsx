import { useState, type KeyboardEvent } from 'react';
import { X, Plus } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
}

const PRESET_TAGS = ['Anime', 'Drama', 'Comedy', 'Action', 'Documentary', 'Thriller'];

function normalize(tag: string) {
  return tag.trim().replace(/\s+/g, ' ');
}

export function TagInput({ value, onChange, suggestions = [], placeholder = 'Add tag…' }: TagInputProps) {
  const [draft, setDraft] = useState('');

  const lower = value.map((t) => t.toLowerCase());
  const presets = [...new Set([...PRESET_TAGS, ...suggestions])].filter(
    (t) => !lower.includes(t.toLowerCase())
  );

  const addTag = (raw: string) => {
    const t = normalize(raw);
    if (!t) return;
    if (lower.includes(t.toLowerCase())) return;
    onChange([...value, t]);
    setDraft('');
  };

  const removeTag = (tag: string) => {
    onChange(value.filter((t) => t !== tag));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(draft);
    } else if (e.key === 'Backspace' && !draft && value.length > 0) {
      removeTag(value[value.length - 1]);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {value.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary px-2.5 py-0.5 text-[11px] font-medium"
          >
            {tag}
            <button
              type="button"
              onClick={() => removeTag(tag)}
              className="hover:text-destructive"
              aria-label={`Remove ${tag}`}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className="bg-secondary/50 border-0 h-9 text-sm"
        />
        <button
          type="button"
          onClick={() => addTag(draft)}
          disabled={!draft.trim()}
          className={cn(
            'shrink-0 inline-flex items-center justify-center rounded-md h-9 w-9 bg-primary text-primary-foreground',
            'disabled:opacity-40 disabled:cursor-not-allowed'
          )}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      {presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {presets.slice(0, 8).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => addTag(p)}
              className="rounded-full border border-border/60 bg-card px-2 py-0.5 text-[10px] text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
            >
              + {p}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}