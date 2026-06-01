import { useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, List, Plus, Settings, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';

const tabs = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/list', icon: List, label: 'Watch List' },
  { path: '/add', icon: Plus, label: 'Add', fab: true },
  { path: '/completed', icon: Trophy, label: 'Completed' },
  { path: '/settings', icon: Settings, label: 'Settings' },
];

export default function BottomNav() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t bg-card/80 backdrop-blur-xl safe-bottom safe-x">
      <div className="mx-auto flex h-16 max-w-md items-center justify-around px-2">
        {tabs.map((tab) => {
          const active = tab.path === '/'
            ? location.pathname === '/'
            : location.pathname.startsWith(tab.path);

          if (tab.fab) {
            return (
              <button
                key={tab.path}
                onClick={() => navigate(tab.path)}
                className="flex h-12 w-12 items-center justify-center bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95 rounded-2xl mt-0 mb-[5px]"
              >
                <tab.icon className="h-6 w-6" />
              </button>
            );
          }

          return (
            <button
              key={tab.path}
              onClick={() => navigate(tab.path)}
              className={cn(
                'flex flex-col items-center gap-0.5 px-3 py-1 transition-colors',
                active ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              <tab.icon className="h-5 w-5" />
              <span className="text-[10px] font-medium">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
