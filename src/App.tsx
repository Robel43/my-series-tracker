import { BrowserRouter, Route, Routes, useNavigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import BottomNav from "@/components/BottomNav";
import Dashboard from "./pages/Dashboard";
import WatchList from "./pages/WatchList";
import AddEditEntry from "./pages/AddEditEntry";
import SettingsPage from "./pages/SettingsPage";
import NotFound from "./pages/NotFound";
import TrashPage from "./pages/TrashPage";
import CompletedPage from "./pages/CompletedPage";
import CustomizeDashboardPage from "./pages/CustomizeDashboardPage";
import CollectionsPage from "./pages/CollectionsPage";
import { useTheme } from "@/hooks/useTheme";
import { useEffect, useState } from "react";
import { initNotifications } from "@/services/notificationsService";
import Onboarding, { hasSeenOnboarding } from "@/components/Onboarding";
import FeatureTour, { hasSeenTour } from "@/components/FeatureTour";
import { purgeExpiredTrash } from "@/services/entriesService";
import { refreshWidget } from "@/services/widgetService";
import { useAndroidBackButton } from "@/hooks/useAndroidBackButton";

function RouterShell() {
  useAndroidBackButton();
  const navigate = useNavigate();

  // Handle deep links from the Android home-screen widget:
  //   seriestracker://entry/<id> → /edit/<id>
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    (async () => {
      try {
        const { App: CapApp } = await import('@capacitor/app');
        const handle = await CapApp.addListener('appUrlOpen', ({ url }) => {
          if (!url) return;
          const match = url.match(/^seriestracker:\/\/entry\/(\d+)/i);
          if (match) navigate(`/edit/${match[1]}`);
        });
        cleanup = () => handle.remove();
      } catch {
        // @capacitor/app not available on web — safe to ignore.
      }
    })();
    return () => { cleanup?.(); };
  }, [navigate]);

  return (
    <div className="mx-auto max-w-md min-h-screen safe-top safe-x">
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/list" element={<WatchList />} />
        <Route path="/add" element={<AddEditEntry />} />
        <Route path="/edit/:id" element={<AddEditEntry />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/trash" element={<TrashPage />} />
        <Route path="/completed" element={<CompletedPage />} />
        <Route path="/settings/dashboard" element={<CustomizeDashboardPage />} />
        <Route path="/settings/collections" element={<CollectionsPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <BottomNav />
    </div>
  );
}

const App = () => {
  useTheme();
  const [showOnboarding, setShowOnboarding] = useState(() => !hasSeenOnboarding());
  const [showTour, setShowTour] = useState(() => hasSeenOnboarding() && !hasSeenTour());

  useEffect(() => {
    initNotifications();
    // Auto-purge entries that have been in the Trash for >30 days.
    purgeExpiredTrash().catch(() => {});
    // Push initial "Up Next" data to the Android home-screen widget on launch.
    refreshWidget();
  }, []);

  return (
    <TooltipProvider>
      <Sonner />
      {showOnboarding && (
        <Onboarding onDone={() => {
          setShowOnboarding(false);
          if (!hasSeenTour()) setShowTour(true);
        }} />
      )}
      {!showOnboarding && showTour && <FeatureTour onDone={() => setShowTour(false)} />}
      <BrowserRouter>
        <RouterShell />
      </BrowserRouter>
    </TooltipProvider>
  );
};

export default App;
