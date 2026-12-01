import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts" },
  format: ["esm", "cjs"],
  dts: { resolve: [/^@inline\//] },
  clean: true,
  sourcemap: true,
  noExternal: [/^@inline\//],
  external: ["yaml", "elkjs"],
});