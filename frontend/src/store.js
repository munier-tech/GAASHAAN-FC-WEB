import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { setAuthToken, setAuthRefreshHandler, setAuthLogoutHandler, refreshSession } from './api';

// Only the short-lived ACCESS token is persisted (in localStorage). The refresh
// token lives exclusively in an HttpOnly cookie managed by the backend and is
// never visible to JavaScript.
export const useSiteStore = create(persist((set) => ({
  menuOpen: false,
  token: '',
  clubSettings: null,
  setMenuOpen: (menuOpen) => set({ menuOpen }),
  setToken: (token) => { setAuthToken(token); set({ token }); },
  setClubSettings: (clubSettings) => set({ clubSettings }),
}), {
  name: 'gaashaan-auth',
  partialize: (state) => ({ token: state.token }),
}));

// Push any persisted access token into the api layer on startup so the first
// request after a reload is authenticated; the refresh cookie is sent
// automatically with credentials.
const initial = useSiteStore.getState();
setAuthToken(initial.token);

// Keep the store in sync when the api layer refreshes or clears the session.
setAuthRefreshHandler((token) => {
  setAuthToken(token);
  useSiteStore.setState({ token });
});
setAuthLogoutHandler(() => {
  setAuthToken('');
  useSiteStore.setState({ token: '' });
});

// ---- Persistent admin session -------------------------------------------
// The access token is short-lived (5 minutes). Without proactive refresh it can
// expire while an admin browses the public site, and the next admin request 401s.
// We refresh the access token (single-flight, cookie-based) on bootstrap, when the
// tab regains focus, and on a periodic tick so the session survives navigation
// between the public site and the dashboard. A genuine 401 (invalid/expired
// refresh token) clears the session; transient network errors are ignored so a
// flaky connection never signs the admin out.
function safeRefresh() {
  if (!useSiteStore.getState().token) return Promise.resolve();
  return refreshSession().catch((error) => {
    if (error?.response?.status === 401) {
      setAuthToken('');
      useSiteStore.setState({ token: '' });
    }
    // Network / 5xx: keep the current session; the next tick will retry.
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('focus', safeRefresh);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') safeRefresh();
  });
  // Keep the access token fresh while the tab is open (5 min TTL, refresh at 4).
  window.setInterval(safeRefresh, 4 * 60 * 1000);
  // Recover an expired access token immediately on load.
  safeRefresh();
}