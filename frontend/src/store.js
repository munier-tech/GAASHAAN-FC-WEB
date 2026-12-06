import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { setAuthToken, setRefreshToken, setAuthRefreshHandler, setAuthLogoutHandler } from './api';

export const useSiteStore = create(persist((set) => ({
  menuOpen: false,
  token: '',
  refreshToken: '',
  clubSettings: null,
  setMenuOpen: (menuOpen) => set({ menuOpen }),
  setToken: (token) => { setAuthToken(token); set({ token }); },
  setRefreshToken: (token) => { setRefreshToken(token); set({ refreshToken: token }); },
  setClubSettings: (clubSettings) => set({ clubSettings }),
}), {
  name: 'gaashaan-auth',
  partialize: (state) => ({ token: state.token, refreshToken: state.refreshToken }),
}));

// Push any persisted tokens into the api layer on startup so the very first
// request after a reload is authenticated and refresh can work immediately.
const initial = useSiteStore.getState();
setAuthToken(initial.token);
setRefreshToken(initial.refreshToken);

// Keep the store in sync when the api layer refreshes or clears the session.
setAuthRefreshHandler((token, refresh) => {
  setAuthToken(token);
  setRefreshToken(refresh);
  useSiteStore.setState({ token, refreshToken: refresh });
});
setAuthLogoutHandler(() => {
  setAuthToken('');
  setRefreshToken('');
  useSiteStore.setState({ token: '', refreshToken: '' });
});