const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://127.0.0.1:8000"
).replace(/\/$/, "");

const READ_TIMEOUT = 15000;
const WRITE_TIMEOUT = 60000;

async function request(path, options = {}) {
  const method = options.method || "GET";

  const isRead = method === "GET";

  const timeoutSignal = AbortSignal.timeout(
    isRead ? READ_TIMEOUT : WRITE_TIMEOUT
  );

  const signal = options.signal
    ? AbortSignal.any([
        options.signal,
        timeoutSignal,
      ])
    : timeoutSignal;

  try {
    const response = await fetch(
      `${BASE_URL}${path}`,
      {
        ...options,
        signal,

        headers: {
          ...(options.body
            ? { "Content-Type": "application/json" }
            : {}),

          ...options.headers,
        },
      }
    );

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => null);

      const message = Array.isArray(error?.detail)
        ? error.detail
            .map((item) => item.msg)
            .join("; ")
        : error?.detail;

      throw new Error(
        typeof message === "string"
          ? message
          : `Request failed: ${response.status}`
      );
    }

    if (response.status === 204) {
      return null;
    }

    return await response.json();

  } catch (err) {
  if (options.signal?.aborted) {
    throw err;
  }

  if (timeoutSignal.aborted) {
    throw new Error(
      isRead
        ? "Backend request timed out. Please try again."
        : "Request timed out. The operation may have completed. Refresh before retrying.",
      { cause: err }
    );
  }

  if (err instanceof TypeError) {
    throw new Error(
      isRead
        ? "Unable to communicate with the backend. Check whether FastAPI is running."
        : "Connection lost. Refresh the dashboard before retrying the operation.",
      { cause: err }
    );
  }

  throw err;
 }
}
export const api = {
  getOverview: (signal) =>
    request("/analytics/overview", { signal }),

  getAllAnalytics: (signal) =>
    request("/analytics/apis", { signal }),

  getAnalytics: (id, signal) =>
    request(`/analytics/apis/${id}`, { signal }),

  getAPIs: () =>
    request("/apis"),

  getAPI: (id) =>
    request(`/apis/${id}`),

  createAPI: (data) =>
    request("/apis", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateAPI: (id, data) =>
    request(`/apis/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteAPI: (id) =>
    request(`/apis/${id}`, {
      method: "DELETE",
    }),

  checkAPI: (id) =>
    request(`/apis/${id}/check`, {
      method: "POST",
    }),

  getLogs: (id, limit = 50, signal) =>
    request(`/apis/${id}/logs?limit=${limit}`, {
      signal,
    }),
};