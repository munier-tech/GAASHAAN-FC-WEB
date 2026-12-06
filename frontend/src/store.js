import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { setAuthToken, setAuthRefreshHandler, setAuthLogoutHandler } from './api';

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