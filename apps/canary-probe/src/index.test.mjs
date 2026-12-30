import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import test from "node:test";
import { runProbe } from "./index.mjs";

test("canary-probe observes 503 scheduled exercise and 200 recovery on /canary", async () => {
  let degraded = true;
  const server = http.createServer((_req, res) => {
    res.writeHead(degraded ? 503 : 200, { "content-type": "application/json" });
    res.end(JSON.stringify({ canary: degraded ? "scheduled-exercise" : "ok" }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}/canary`;
  try {
    const failed = await runProbe(url);
    assert.equal(failed.ok, false);
    assert.equal(failed.status, 503);

    degraded = false;
    const recovered = await runProbe(url);
    assert.equal(recovered.ok, true);
    assert.equal(recovered.status, 200);
  } finally {
    server.close();
  }
});
