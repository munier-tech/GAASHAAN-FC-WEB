import axios from 'axios';

// Single source of truth for the API base URL.
// - Production (Vercel): set VITE_API_BASE_URL to the full backend base, e.g.
//   https://gaashaan-api.onrender.com/api/v1
// - Local dev/preview: leave it empty so the relative "/api/v1" is proxied by Vite.
// VITE_API_URL is still honoured as a legacy fallback.
const baseURL = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '/api/v1';

const api = axios.create({
  baseURL,
  timeout: 8000,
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
  if (!url.startsWith('/uploads/')) return url;
  try {
    const apiURL = new URL(api.defaults.baseURL, window.location.origin);
    return new URL(url, apiURL.origin).toString();
  } catch {
    return url;
  }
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