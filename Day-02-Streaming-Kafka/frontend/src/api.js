const BASE = import.meta.env.VITE_API_BASE || "";

export function getToken() {
  return localStorage.getItem("sp_token");
}

export async function api(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data?.detail;
    throw new Error(
      typeof detail === "string" ? detail : detail?.[0]?.msg || res.statusText
    );
  }
  return data;
}

export function money(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

export function dateTime(value) {
  return value ? new Date(value).toLocaleString() : "-";
}
