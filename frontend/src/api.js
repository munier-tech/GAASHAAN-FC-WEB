import axios from 'axios';

// Single source of truth for the API base URL.
// - Production (Vercel): set VITE_API_BASE_URL to the full backend base, e.g.
//   https://gaashaan-api.onrender.com/api/v1
// - Local dev/preview: leave it empty so the relative "/api/v1" is proxied by Vite.
// VITE_API_URL is still honoured as a legacy fallback.
const configuredBaseURL = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '';
const isLoopbackURL = /^https?:\/\/(?:localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i.test(configuredBaseURL);
// Keep a bad local API setting from being embedded in a production build.
const baseURL = import.meta.env.PROD && isLoopbackURL ? '/api/v1' : configuredBaseURL || '/api/v1';

const api = axios.create({
  baseURL,
  timeout: 20000,
  withCredentials: true, // send the HttpOnly refresh cookie on same-origin requests
});

let authToken = '';
let refreshHandler = null;
let logoutHandler = null;
let refreshPromise = null;

api.interceptors.request.use((config) => {
  if (authToken) config.headers.Authorization = `Bearer ${authToken}`;
  return config;
});

// Sync hooks registered by the store so the UI state follows token changes.
export function setAuthRefreshHandler(fn) { refreshHandler = fn; }
export function setAuthLogoutHandler(fn) { logoutHandler = fn; }

export function setAuthToken(token) {
  authToken = token || '';
}

// Single-flight refresh: concurrent 401s share one refresh operation. The refresh
// token is read from the HttpOnly cookie by the backend (credentials included).
function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${baseURL}/auth/refresh`, {}, { withCredentials: true })
      .then(({ data }) => {
        authToken = data.token;
        if (refreshHandler) refreshHandler(data.token);
        return data.token;
      })
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

// Proactive refresh entry point used by the store to keep the short-lived access
// token fresh (e.g. on app bootstrap, tab focus, or a periodic tick) so an admin
// session does not silently expire while browsing the public site. Shares the
// same single-flight promise as the 401 retry path, so it never races itself.
export function refreshSession() {
  return refreshAccessToken();
}

// On an expired access token (401), transparently refresh once and retry.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error || {};
    // Only a genuine access-token rejection (401) on a protected resource is a
    // candidate for refresh. Auth endpoints are never refreshed: a failed login
    // or logout must surface its own error, and the refresh endpoint must not
    // recurse into itself.
    const url = config?.url || '';
    const isAuthEndpoint = url.includes('/auth/refresh') || url.includes('/auth/login') || url.includes('/auth/logout');
    if (
      response?.status === 401 &&
      config &&
      !config._retry &&
      !isAuthEndpoint
    ) {
      config._retry = true;
      try {
        const newToken = await refreshAccessToken();
        config.headers.Authorization = `Bearer ${newToken}`;
        return api(config);
      } catch (refreshError) {
        authToken = '';
        if (logoutHandler) logoutHandler();
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  },
);

export function resolveMediaURL(url) {
  if (!url) return url;
  if (url.startsWith('http://localhost:5174/uploads/')) {
    url = url.replace('http://localhost:5174/uploads/', '/uploads/');
  }
  // Absolute HTTP(S) URLs (Vercel Blob, etc.) pass through unchanged
  if (/^https?:\/\//i.test(url)) return url;
  // Resolve relative paths (e.g. /uploads/xxx.jpg) against the API base path
  // so they route through /api/v1/uploads/ on Vercel (and /uploads/ locally via Vite proxy).
  try {
    const apiURL = new URL(api.defaults.baseURL, window.location.origin);
    const apiBase = apiURL.origin + apiURL.pathname.replace(/\/+$/, '');
    return apiBase + url;
  } catch {
    return url;
  }
}

const unavailableMediaImage = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#27272a"/><stop offset="1" stop-color="#09090b"/></linearGradient></defs><rect width="640" height="360" fill="url(#bg)"/><g fill="none" stroke="#84cc16" stroke-linecap="round" stroke-linejoin="round" stroke-width="8" opacity=".8"><rect x="250" y="95" width="140" height="110" rx="12"/><circle cx="350" cy="130" r="13"/><path d="m260 190 43-44 29 28 20-20 28 38"/></g><text x="320" y="260" fill="#fafafa" font-family="Arial,sans-serif" font-size="20" font-weight="700" text-anchor="middle" letter-spacing="2">IMAGE UNAVAILABLE</text></svg>',
)}`;

export function handleMediaError(event) {
  const image = event.currentTarget;
  if (image.src === unavailableMediaImage) return;
  image.src = unavailableMediaImage;
}

export async function getPublicContent(path) {
  try {
    const { data } = await api.get(path);
    return { data: data?.data ?? data ?? null, error: null };
  } catch (error) {
    return { data: null, error };
  }
}

export default api;