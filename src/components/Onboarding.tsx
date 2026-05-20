import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Film, Bell, Tags, Sparkles, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { setUserName } from '@/lib/userProfile';

const STORAGE_KEY = 'st-onboarding-seen';

export function hasSeenOnboarding(): boolean {
  return localStorage.getItem(STORAGE_KEY) === 'true';
}

export function markOnboardingSeen(): void {
  localStorage.setItem(STORAGE_KEY, 'true');
}

const slides = [
  {
    icon: Film,
    title: 'Track everything you watch',
    body: 'Log movies and series in one private, offline-first library. No accounts, no sync — just yours.',
  },
  {
    icon: Sparkles,
    title: 'Stay on top of progress',
    body: 'Quick +1 episode, smart season rollovers, and a Catch Up list for series you’re falling behind on.',
  },
  {
    icon: Bell,
    title: 'Gentle reminders',
    body: 'Optional notifications for upcoming releases and a nudge when you haven’t updated a series in a while.',
  },
  {
    icon: Tags,
    title: 'Organize your way',
    body: 'Tag entries (Anime, Drama…), filter by platform, and back up everything as JSON whenever you want.',
  },
];

const NAME_STEP = slides.length; // last step

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [name, setName] = useState('');
  const isNameStep = i === NAME_STEP;
  const last = isNameStep;
  const Slide = isNameStep ? null : slides[i];
  const Icon = Slide?.icon ?? UserRound;
  const totalSteps = slides.length + 1;

  const finish = () => {
    setUserName(name);
    markOnboardingSeen();
    onDone();
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-background safe-top safe-bottom safe-x">
      <div className="flex justify-end p-4">
        {!last && (
          <button
            onClick={finish}
            className="text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Skip
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        <div className="mb-8 flex h-24 w-24 items-center justify-center rounded-3xl bg-primary/10 text-primary shadow-sm">
          <Icon className="h-12 w-12" />
        </div>
        {isNameStep ? (
          <>
            <h2 className="text-2xl font-bold tracking-tight mb-3">What should we call you?</h2>
            <p className="max-w-xs text-sm text-muted-foreground leading-relaxed mb-6">
              We’ll use your name to personalize the dashboard and reminders. Stays on your device — leave blank to skip.
            </p>
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') finish(); }}
              placeholder="Your name"
              maxLength={40}
              className="max-w-xs h-12 text-center text-base"
            />
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold tracking-tight mb-3">{Slide!.title}</h2>
            <p className="max-w-xs text-sm text-muted-foreground leading-relaxed">{Slide!.body}</p>
          </>
        )}
      </div>

      <div className="flex items-center justify-center gap-1.5 pb-6">
        {Array.from({ length: totalSteps }).map((_, idx) => (
          <span
            key={idx}
            className={cn(
              'h-1.5 rounded-full transition-all',
              idx === i ? 'w-6 bg-primary' : 'w-1.5 bg-muted'
            )}
          />
        ))}
      </div>

      <div className="px-6 pb-8">
        <Button
          className="w-full h-12 text-base font-semibold"
          onClick={() => (last ? finish() : setI(i + 1))}
        >
          {last ? 'Get Started' : 'Next'}
        </Button>
      </div>
    </div>
  );
}