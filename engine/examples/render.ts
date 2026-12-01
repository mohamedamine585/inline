import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { formatDiagnostic, render } from "@inline/engine";

const [input, output] = process.argv.slice(2);
if (!input) {
  console.error("usage: npm run render -- <file.inline.yml> [out.svg]");
  process.exit(2);
}
const result = await render(readFileSync(input, "utf8"));
for (const d of result.diagnostics) console.error(formatDiagnostic(d, input));

if (result.svg) {
  const out = output ?? `examples/out/${basename(input).replace(/\.inline\.ya?ml$|\.ya?ml$/, "")}.svg`;
  writeFileSync(out, result.svg);
  console.log(`wrote ${out}`);
} else {
  console.error("no output: fix the errors above");
  process.exit(1);
}
