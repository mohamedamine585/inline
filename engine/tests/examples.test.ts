import { describe, expect, it } from "vitest";
import { render } from "@inline/engine";
import { readFileSync, readdirSync } from "node:fs";

/** Every shipped example except the deliberately broken one must render cleanly. */
const examples = readdirSync("examples")
  .filter((file) => file.endsWith(".inline.yml") && file !== "broken.inline.yml")
  .sort();

describe("shipped examples", () => {
  it.each(examples)("renders %s without diagnostics", async (file) => {
    const result = await render(readFileSync(`examples/${file}`, "utf8"));
    expect(result.diagnostics).toEqual([]);
    expect(result.svg).toBeDefined();
    expect(result.scene).toBeDefined();
  });
});
