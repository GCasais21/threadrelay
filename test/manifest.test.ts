import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { VERSION } from "../src/version.js";

const json = (f: string) => JSON.parse(fs.readFileSync(f, "utf8"));

test("versions match across package, source and plugin manifests", () => {
  const pkg = json("package.json").version;
  const plugin = json(".claude-plugin/plugin.json").version;
  const market = json(".claude-plugin/marketplace.json");
  assert.equal(VERSION, pkg);
  assert.equal(plugin, pkg);
  assert.equal(market.metadata.version, pkg);
  assert.equal(market.plugins[0].version, pkg);
});

test("plugin ships its runtime, skills and icon", () => {
  for (const f of ["dist/mcp-server.mjs", "dist/cli.mjs", ".mcp.json", "skills/retomar/SKILL.md", "skills/configurar/SKILL.md", ".claude-plugin/icon.png"]) {
    assert.ok(fs.existsSync(f), `${f} missing`);
  }
  const mcp = json(".mcp.json");
  assert.match(mcp.mcpServers.threadrelay.args.join(" "), /\$\{CLAUDE_PLUGIN_ROOT\}\/dist\/mcp-server\.mjs/);
});
