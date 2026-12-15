const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

/**
 * Közös API-hívó függvény a backend végpontjaihoz.
 * A session-alapú bejelentkezés miatt minden kérés sütiket is küld.
 */
export async function apiFetch(endpoint, options = {}, baseUrl = API_BASE_URL) {
  const response = await fetch(`${baseUrl}${endpoint}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    // Egyes szerverhibáknál nem érkezik JSON-válasz.
  }

  if (!response.ok) {
    throw new Error(data.error || data.message || `Szerverhiba (${response.status}).`);
  }

  return data;
}

export const wordleApiFetch = (endpoint, options = {}) =>
  apiFetch(endpoint, options, `${API_BASE_URL}/wordle`);
