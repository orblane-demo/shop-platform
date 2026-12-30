import { probeEndpoint } from "@orblane-demo/shop-client";
import pino from "pino";

const canaryUrl =
  process.env.CANARY_URL ?? "http://notifications-api.shop-live.svc.cluster.local:8082/canary";
const logger = pino({ name: "canary-probe", level: process.env.LOG_LEVEL ?? "info" });

export async function runProbe(url = canaryUrl) {
  return probeEndpoint(url);
}

if (process.argv[1]?.endsWith("index.mjs")) {
  const out = await runProbe();
  logger.info(
    { ok: out.ok, status: out.status, latencyMs: out.latencyMs, recordedAt: out.recordedAt },
    "canary probed",
  );
  if (!out.ok) process.exitCode = 1;
}
