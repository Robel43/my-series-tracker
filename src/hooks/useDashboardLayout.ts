import { useEffect, useState, useCallback } from 'react';

// All dashboard sections in their default order. Adding a new section in the
// future: append the id here and render a matching case in Dashboard.tsx.
export const DASHBOARD_SECTIONS = [
  'stats',
  'pinned',
  'status',
  'activity',
  'continueWatching',
  'catchUp',
  'staleSuggestions',
  'surprise',
  'upcoming',
  'topRated',
  'tagAnalytics',
  'platforms',
  'recentlyCompleted',
] as const;

export type DashboardSectionId = typeof DASHBOARD_SECTIONS[number];

export const SECTION_LABELS: Record<DashboardSectionId, string> = {
  stats: 'Stats overview',
  pinned: 'Pinned favorites',
  status: 'Status breakdown',
  activity: 'Activity & streaks',
  continueWatching: 'Continue watching',
  catchUp: 'Catch up',
  staleSuggestions: 'Forgotten series',
  surprise: 'Surprise me',
  upcoming: 'Upcoming releases',
  topRated: 'Top rated',
  tagAnalytics: 'Your taste (tags)',
  platforms: 'By platform',
  recentlyCompleted: 'Recently completed',
};

export interface SectionConfig {
  id: DashboardSectionId;
  visible: boolean;
}

const STORAGE_KEY = 'st-dashboard-layout';

function defaultLayout(): SectionConfig[] {
  return DASHBOARD_SECTIONS.map(id => ({ id, visible: true }));
}

function loadLayout(): SectionConfig[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultLayout();
    const parsed = JSON.parse(raw) as SectionConfig[];
    // Reconcile with current section set so newly added sections appear and
    // removed ones are dropped — keeps stored layout future-proof.
    const known = new Set(DASHBOARD_SECTIONS);
    const result: SectionConfig[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (known.has(item.id as DashboardSectionId) && !seen.has(item.id)) {
        result.push({ id: item.id as DashboardSectionId, visible: !!item.visible });
        seen.add(item.id);
      }
    }
    for (const id of DASHBOARD_SECTIONS) {
      if (!seen.has(id)) result.push({ id, visible: true });
    }
    return result;
  } catch {
    return defaultLayout();
  }
}

export function useDashboardLayout() {
  const [layout, setLayout] = useState<SectionConfig[]>(loadLayout);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  }, [layout]);

  const reorder = useCallback((from: number, to: number) => {
    setLayout(prev => {
      const next = prev.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }, []);

  const toggleVisible = useCallback((id: DashboardSectionId) => {
    setLayout(prev => prev.map(s => (s.id === id ? { ...s, visible: !s.visible } : s)));
  }, []);

  const reset = useCallback(() => setLayout(defaultLayout()), []);

  return { layout, setLayout, reorder, toggleVisible, reset };
}