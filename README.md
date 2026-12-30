# shop-platform

Monorepo for the one-shot job runners, shared HTTP client, and monitoring assets for the Brightwave demo shop:

- `packages/shop-client` — Shared HTTP client with timeouts and `zod` order validation (`@orblane-demo/shop-client`).
- `apps/traffic-generator` — One-shot runner that submits one test order to `storefront` (`POST /orders`); Kubernetes runs it every minute via `CronJob`.
- `apps/canary-probe` — One-shot runner that probes `notifications-api` (`GET /canary`); Kubernetes runs it every two minutes via `CronJob`.
- `monitoring/` — Fixed-query Grafana dashboard JSON (`dashboards/brightwave-shop.json`), six Prometheus recording rules (`recording-rules.yaml`), and a metric-contract check (`metrics-contract.test.mjs`).

## Run locally

Requires Node.js >= 26 and `pnpm@12.10.1`.

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm test
STOREFRONT_URL=http://127.0.0.1:8080 node apps/traffic-generator/src/index.mjs
CANARY_URL=http://127.0.0.1:8082/canary node apps/canary-probe/src/index.mjs
```
