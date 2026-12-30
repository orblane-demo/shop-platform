import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import test from "node:test";
import { runTraffic } from "./index.mjs";

test("traffic-generator submits a test order to storefront POST /orders", async () => {
  let path = "";
  let body = null;
  const server = http.createServer(async (req, res) => {
    path = req.url ?? "";
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    res.writeHead(202, { "content-type": "application/json" });
    res.end(JSON.stringify({ orderId: "ord-demo-1" }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const out = await runTraffic(`http://127.0.0.1:${server.address().port}`);
    assert.equal(path, "/orders");
    assert.deepEqual(body, { sku: "demo-widget-1", quantity: 1 });
    assert.equal(out.ok, true);
    assert.equal(out.status, 202);
  } finally {
    server.close();
  }
});
