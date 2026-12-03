const BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

export function getToken() { return localStorage.getItem("respec_access"); }
export function saveTokens(data) {
  localStorage.setItem("respec_access", data.access_token);
  localStorage.setItem("respec_refresh", data.refresh_token);
}
export function clearTokens() {
  localStorage.removeItem("respec_access");
  localStorage.removeItem("respec_refresh");
}
export async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${BASE}${path}`, { ...options, headers });
  if (response.status === 204) return null;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || `Request failed (${response.status})`);
  return body;
}
export async function auth(path, payload) {
  const result = await api(path, { method: "POST", body: JSON.stringify(payload) });
  saveTokens(result);
  return result;
}
