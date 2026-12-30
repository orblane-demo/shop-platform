import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import test from "node:test";
import { orderSchema, probeEndpoint, submitOrder } from "./index.mjs";

test("shop-client validates orders and calls endpoints with timeout", async () => {
  assert.throws(() => orderSchema.parse({ sku: "", quantity: 1 }));
  assert.throws(() => orderSchema.parse({ sku: " demo-widget-1 ", quantity: 1 }));
  assert.throws(() => orderSchema.parse({ sku: "bad sku!", quantity: 1 }));
  assert.deepEqual(orderSchema.parse({ sku: "demo-widget-1", quantity: 2 }), {
    sku: "demo-widget-1",
    quantity: 2,
  });

  const server = http.createServer((req, res) => {
    if (req.url === "/slow") {
      setTimeout(() => {
        if (!res.writableEnded) {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: true }));
        }
      }, 250).unref();
      return;
    }
    if (req.method === "POST" && req.url === "/orders") {
      res.writeHead(202, { "content-type": "application/json" });
      res.end(JSON.stringify({ orderId: "ord-client-1" }));
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ canary: "ok" }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const orderRes = await submitOrder(base, { sku: "demo-widget-1", quantity: 1 });
    assert.equal(orderRes.ok, true);
    assert.equal(orderRes.status, 202);
    assert.equal(orderRes.body.orderId, "ord-client-1");

    const probeRes = await probeEndpoint(`${base}/canary`);
    assert.equal(probeRes.ok, true);
    assert.equal(probeRes.status, 200);

    await assert.rejects(
      () => probeEndpoint(`${base}/slow`, 50),
      (err) => err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError"),
    );
  } finally {
    server.close();
  }
});
