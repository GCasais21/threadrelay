// Bundles the CLI and MCP server into self-contained files in dist/ so the plugin runs without `npm install`.
import { build } from "esbuild";

const common = {
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  external: ["node:*"],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  legalComments: "none",
};
await build({ ...common, entryPoints: ["src/cli.ts"], outfile: "dist/cli.mjs", banner: { js: "#!/usr/bin/env node\n" + common.banner.js } });
await build({ ...common, entryPoints: ["src/mcp-server.ts"], outfile: "dist/mcp-server.mjs" });
console.log("built dist/cli.mjs and dist/mcp-server.mjs");
