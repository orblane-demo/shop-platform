import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import test from "node:test";
import { runProbe } from "./index.mjs";

test("canary-probe reports HTTP status from /canary", async () => {
  const server = http.createServer((_req, res) => {
    res.writeHead(503, { "content-type": "application/json" });
    res.end(JSON.stringify({ canary: "scheduled-exercise" }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const out = await runProbe(`http://127.0.0.1:${server.address().port}/canary`);
    assert.equal(out.ok, false);
    assert.equal(out.status, 503);
  } finally {
    server.close();
  }
});
