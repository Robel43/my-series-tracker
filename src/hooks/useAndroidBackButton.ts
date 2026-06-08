import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';

/**
 * Capacitor Android back-button handling.
 *
 * - On a root tab (`/`, `/list`, `/settings`), the hardware back button
 *   asks Android to minimize/exit the app (matches typical Android UX).
 * - On any other screen, it navigates back in the SPA history.
 * - On non-native platforms this is a no-op.
 */
export function useAndroidBackButton() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const rootRoutes = new Set<string>(['/', '/list', '/settings']);

    const handle = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (rootRoutes.has(location.pathname)) {
        CapApp.exitApp();
      } else if (canGoBack) {
        navigate(-1);
      } else {
        navigate('/');
      }
    });

    return () => {
      handle.then((h) => h.remove()).catch(() => {});
    };
  }, [location.pathname, navigate]);
}