import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import test from "node:test";
import { FIXED_AGENT_QUESTIONS, runAgentQuestion, runTraffic } from "./index.mjs";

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

test("traffic-generator asks the four fixed daily questions with real order IDs where needed", async () => {
  assert.equal(FIXED_AGENT_QUESTIONS.length, 4);
  const asked = [];
  let seq = 0;

  const storefront = http.createServer((_req, res) => {
    seq += 1;
    res.writeHead(202, { "content-type": "application/json" });
    res.end(JSON.stringify({ orderId: `ord-live-${seq}` }));
  });
  const orderSupport = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    asked.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ outcome: "return_allowed", mode: "recorded" }));
  });

  storefront.listen(0, "127.0.0.1");
  orderSupport.listen(0, "127.0.0.1");
  await Promise.all([once(storefront, "listening"), once(orderSupport, "listening")]);
  const sfUrl = `http://127.0.0.1:${storefront.address().port}`;
  const osUrl = `http://127.0.0.1:${orderSupport.address().port}`;

  try {
    for (let i = 0; i < FIXED_AGENT_QUESTIONS.length; i += 1) {
      const out = await runAgentQuestion({ index: i, storefront: sfUrl, orderSupport: osUrl });
      assert.equal(out.ok, true);
      assert.equal(out.questionId, FIXED_AGENT_QUESTIONS[i].id);
    }
    assert.equal(asked.length, 4);
    assert.deepEqual(Object.keys(asked[0]).sort(), ["orderId", "question"]);
    assert.equal(asked[0].orderId, "ord-unknown-demo-000"); // unknown order, nothing created
    assert.equal(asked[1].orderId, "ord-live-1");
    assert.equal(seq, 3); // three real orders for the three questions that need one
  } finally {
    storefront.close();
    orderSupport.close();
  }
});
