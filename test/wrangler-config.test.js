import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const config = JSON.parse(
  readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, ""),
);

test("every environment, previews included, writes request metrics to deaftly_requests", () => {
  const scopes = { top: config, ...config.env, previews: config.env.preview.previews };
  for (const [name, env] of Object.entries(scopes)) {
    expect(env.analytics_engine_datasets, name).toContainEqual({ binding: "REQUESTS", dataset: "deaftly_requests" });
  }
});

test("only production counts downloads", () => {
  const { production, ...others } = { top: config, ...config.env, previews: config.env.preview.previews };
  expect(production.analytics_engine_datasets).toContainEqual({ binding: "ANALYTICS", dataset: "deaftly_downloads" });
  for (const [name, env] of Object.entries(others)) {
    expect(
      env.analytics_engine_datasets.map(dataset => dataset.binding),
      name,
    ).toEqual(["REQUESTS"]);
  }
});
