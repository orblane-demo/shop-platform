import { z } from "zod";

export const SKU_PATTERN = /^[A-Za-z0-9._-]{1,64}$/u;

export const orderSchema = z.object({
  sku: z.string().regex(SKU_PATTERN),
  quantity: z.number().int().min(1).max(10),
});

export async function fetchJsonWithTimeout(url, init = {}, timeoutMs = 2_000) {
  const started = performance.now();
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const body = await response.json().catch(() => null);
  return {
    ok: response.ok,
    status: response.status,
    body,
    latencyMs: Number((performance.now() - started).toFixed(2)),
    recordedAt: new Date().toISOString(),
  };
}

export async function submitOrder(storefrontUrl, order, timeoutMs = 5_000) {
  const validated = orderSchema.parse(order);
  const base = storefrontUrl.replace(/\/+$/u, "");
  return fetchJsonWithTimeout(
    `${base}/orders`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validated),
    },
    timeoutMs,
  );
}

export async function probeEndpoint(url, timeoutMs = 2_000) {
  return fetchJsonWithTimeout(url, { method: "GET" }, timeoutMs);
}
