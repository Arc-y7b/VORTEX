import fs from "fs";
import path from "path";
import { build } from "esbuild";

const root = process.cwd();
const entry = path.join(root, "companion", "vortex-agent.ts");
const outFile = path.join(root, "public", "vortex-companion.cjs");

await build({
  entryPoints: [entry],
  outfile: outFile,
  bundle: true,
  platform: "node",
  target: "node18",
  format: "cjs",
  minify: false,
  legalComments: "none",
});

// Replace tsx shebang with standard node shebang so it runs directly with `node`
const raw = fs.readFileSync(outFile, "utf8");
const normalized = raw.replace(/^#!.*\r?\n/, "#!/usr/bin/env node\n");
fs.writeFileSync(outFile, normalized, "utf8");
fs.chmodSync(outFile, 0o755);

const kb = (fs.statSync(outFile).size / 1024).toFixed(1);
console.log(`Built standalone VORTEX Companion: ${path.relative(root, outFile)} (${kb} KB)`);
