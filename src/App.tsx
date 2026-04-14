import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import BottomNav from "@/components/BottomNav";
import Dashboard from "./pages/Dashboard";
import WatchList from "./pages/WatchList";
import AddEditEntry from "./pages/AddEditEntry";
import SettingsPage from "./pages/SettingsPage";
import NotFound from "./pages/NotFound";
import { useTheme } from "@/hooks/useTheme";

const queryClient = new QueryClient();

const App = () => {
  useTheme();
  return (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Sonner />
      <BrowserRouter>
        <div className="mx-auto max-w-md min-h-screen">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/list" element={<WatchList />} />
            <Route path="/add" element={<AddEditEntry />} />
            <Route path="/edit/:id" element={<AddEditEntry />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          <BottomNav />
        </div>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
  );
};

export default App;
