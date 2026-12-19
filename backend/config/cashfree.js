import "dotenv/config";

// Cashfree PG config. Secrets stay server-side; only the SDK mode is sent to the client.
const cashfreeMode = process.env.CASHFREE_ENV === "production" ? "production" : "sandbox";

const cashfreeBaseUrl =
  cashfreeMode === "production"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";

const cashfreeHeaders = {
  "Content-Type": "application/json",
  Accept: "application/json",
  "x-client-id": process.env.CASHFREE_APP_ID || "",
  "x-client-secret": process.env.CASHFREE_SECRET_KEY || "",
  "x-api-version": "2026-01-01",
};

const cashfreeRequest = async (path, options = {}) => {
  const headers = { ...cashfreeHeaders };
  if (options.idempotencyKey) headers["x-idempotency-key"] = options.idempotencyKey;

  const response = await fetch(`${cashfreeBaseUrl}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `Cashfree request failed (${response.status})`);
  }
  return data;
};

export { cashfreeMode, cashfreeRequest };
