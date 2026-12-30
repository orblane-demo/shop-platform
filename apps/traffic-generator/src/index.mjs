import { submitOrder } from "@orblane-demo/shop-client";
import pino from "pino";

const storefrontUrl =
  process.env.STOREFRONT_URL ?? "http://storefront.shop-live.svc.cluster.local:8080";
const logger = pino({ name: "traffic-generator", level: process.env.LOG_LEVEL ?? "info" });

export async function runTraffic(url = storefrontUrl) {
  return submitOrder(url, { sku: "demo-widget-1", quantity: 1 });
}

if (process.argv[1]?.endsWith("index.mjs")) {
  const result = await runTraffic();
  logger.info({ ok: result.ok, status: result.status, recordedAt: result.recordedAt }, "order sent");
  if (!result.ok) process.exitCode = 1;
}
