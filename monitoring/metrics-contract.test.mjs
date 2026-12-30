import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const monitoringDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(monitoringDir);

function parseRecordingRules(yamlText) {
  const rules = [];
  let current = null;
  for (const rawLine of yamlText.split(/\r?\n/u)) {
    const recordMatch = /^\s*-\s+record:\s*(\S+)\s*$/u.exec(rawLine);
    if (recordMatch) {
      current = { record: recordMatch[1], expr: "" };
      rules.push(current);
      continue;
    }
    const exprMatch = /^\s+expr:\s*(.+?)\s*$/u.exec(rawLine);
    if (exprMatch && current) {
      current.expr = exprMatch[1];
    }
  }
  return rules;
}

function extractMetricIdentifiers(expr) {
  // Strip quoted strings, label matchers {...}, range selectors [5m], and aggregation label lists by (...)
  const stripped = expr
    .replace(/"(?:\\.|[^"])*"/gu, " ")
    .replace(/\{[^}]*\}/gu, " ")
    .replace(/\[[^\]]*\]/gu, " ")
    .replace(/\b(?:by|without)\s*\([^)]*\)/gu, " ");
  const keywords = new Set([
    "sum",
    "rate",
    "max",
    "min",
    "avg",
    "count",
    "histogram_quantile",
    "clamp_min",
    "clamp_max",
    "increase",
    "irate",
    "by",
    "without",
    "and",
    "or",
    "unless",
  ]);
  const matches = stripped.match(/\b[a-zA-Z_:][a-zA-Z0-9_:]*\b/gu) ?? [];
  return [...new Set(matches.filter((token) => !keywords.has(token) && !/^\d/u.test(token)))];
}

test("recording rules stay within budget and reference only exported service metrics", () => {
  const contract = JSON.parse(readFileSync(join(monitoringDir, "exported-metrics.json"), "utf8"));
  const exportedMetrics = new Set(Object.values(contract.services).flat());

  // When sibling service clones exist alongside shop-platform, verify source files emit every declared metric.
  const serviceFiles = {
    storefront: join(repoRoot, "..", "storefront", "src", "metrics.ts"),
    "checkout-api": join(repoRoot, "..", "checkout-api", "cmd", "checkout-api", "metrics.go"),
    "notifications-api": join(repoRoot, "..", "notifications-api", "src", "notifications_api", "metrics.py"),
  };
  for (const [service, filePath] of Object.entries(serviceFiles)) {
    if (!existsSync(filePath)) continue;
    const source = readFileSync(filePath, "utf8");
    for (const metric of contract.services[service]) {
      assert.ok(
        source.includes(metric),
        `Service ${service} (${filePath}) does not emit declared metric ${metric}`,
      );
    }
  }

  const rulesYaml = readFileSync(join(monitoringDir, "recording-rules.yaml"), "utf8");
  const rules = parseRecordingRules(rulesYaml);
  assert.ok(rules.length > 0 && rules.length <= 8, `expected 1..8 recording rules, got ${rules.length}`);

  const ruleNames = new Set();
  for (const rule of rules) {
    assert.ok(!ruleNames.has(rule.record), `duplicate recording rule ${rule.record}`);
    ruleNames.add(rule.record);
    assert.ok(rule.expr.length > 0, `empty expr in rule ${rule.record}`);
    const refs = extractMetricIdentifiers(rule.expr);
    assert.ok(refs.length > 0, `no metric referenced in rule ${rule.record}`);
    for (const ref of refs) {
      assert.ok(
        exportedMetrics.has(ref),
        `recording rule ${rule.record} references unknown metric ${ref}`,
      );
    }
  }
});

test("Grafana dashboard uses fixed queries without variables and only exported or recorded metrics", () => {
  const contract = JSON.parse(readFileSync(join(monitoringDir, "exported-metrics.json"), "utf8"));
  const exportedMetrics = new Set(Object.values(contract.services).flat());
  const rules = parseRecordingRules(readFileSync(join(monitoringDir, "recording-rules.yaml"), "utf8"));
  const allowedMetrics = new Set([...exportedMetrics, ...rules.map((r) => r.record)]);

  const dashboard = JSON.parse(
    readFileSync(join(monitoringDir, "dashboards", "brightwave-shop.json"), "utf8"),
  );
  assert.equal(dashboard.editable, false);
  assert.deepEqual(dashboard.templating?.list, []);
  assert.deepEqual(dashboard.annotations?.list, []);
  assert.ok(Array.isArray(dashboard.panels) && dashboard.panels.length >= 5);

  const allExprs = [];
  for (const panel of dashboard.panels) {
    assert.ok(Array.isArray(panel.targets) && panel.targets.length > 0, `panel ${panel.title} has no targets`);
    for (const target of panel.targets) {
      assert.equal(typeof target.expr, "string");
      assert.ok(target.expr.trim().length > 0, `empty expr in panel ${panel.title}`);
      assert.doesNotMatch(target.expr, /\$/u, `dashboard query must not use template variables: ${target.expr}`);
      allExprs.push(target.expr);
      const refs = extractMetricIdentifiers(target.expr);
      assert.ok(refs.length > 0, `no metric referenced in panel ${panel.title}`);
      for (const ref of refs) {
        assert.ok(
          allowedMetrics.has(ref),
          `panel "${panel.title}" references unknown metric or rule "${ref}"`,
        );
      }
    }
  }

  const joined = allExprs.join("\n");
  assert.match(joined, /shop:http_requests:rate5m/u, "missing request rate panel query");
  assert.match(joined, /shop:http_errors:rate5m/u, "missing error rate panel query");
  assert.match(joined, /shop:http_request_duration_seconds:p95_5m/u, "missing latency panel query");
  assert.match(joined, /shop:canary_degraded:max/u, "missing scheduled canary exercise query");
  assert.match(joined, /shop_build_info/u, "missing release-in-use query");
});
