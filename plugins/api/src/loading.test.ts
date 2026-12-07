import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pluginDefinition, pluginJsonSchema } from "./api.ts";
import { readPlugin } from "./files.ts";
import { createInstalledPluginRuntime } from "./runtime.ts";

const manifest = {
  specVersion: 1, id: "calendar", name: "Calendar", tools: {},
  skills: { scheduling: "Help plan a calendar." },
};

test("registers only installed plugins and refreshes without modifying files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "plugins-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const folder = join(root, "calendar");
  const core = { id: "mux-core", name: "Core", read: {}, write: {} };
  const plugins = createInstalledPluginRuntime(root, [core]);
  assert.deepEqual(await plugins.getAllPlugins(), [core]);
  await mkdir(join(root, ".drafts", "calendar"), { recursive: true });
  await mkdir(join(folder, "skills"), { recursive: true });
  await writeFile(join(folder, "plugin.json"), JSON.stringify(manifest));
  await writeFile(join(folder, "skills", "scheduling.md"), "Check travel time.");
  assert.equal(await plugins.getPlugin("calendar"), undefined);
  await writeFile(join(root, ".reload"), "first");
  const calendar = await plugins.getPlugin("calendar");
  assert.ok(calendar && "skillFiles" in calendar);
  assert.equal(calendar.skillFiles[0].instructions, "Check travel time.");
  assert.equal(calendar.skillFiles[0].id, "plugin:calendar/scheduling");
  await writeFile(join(folder, "skills", "scheduling.md"), "Check length too.");
  await writeFile(join(root, ".reload"), "second");
  const changed = await plugins.getPlugin("calendar");
  assert.ok(changed && "skillFiles" in changed);
  assert.equal(changed.skillFiles[0].instructions, "Check length too.");
  assert.equal(calendar.skillFiles[0].instructions, "Check travel time.");
  await rm(join(folder, "skills", "scheduling.md"));
  await symlink(join(folder, "plugin.json"), join(folder, "skills", "scheduling.md"));
  await assert.rejects(readPlugin(folder));
});

test("validates the version, tool access, endpoint, and package identity", () => {
  assert.equal(pluginDefinition.safeParse({ ...manifest, id: "mux-core" }).success, false);
  assert.equal(pluginDefinition.safeParse({ ...manifest, id: "../calendar" }).success, false);
  assert.equal(pluginDefinition.safeParse({ ...manifest, specVersion: 2 }).success, false);
  const tools = { lookup: { access: "read", description: "Lookup.", inputSchema: { type: "object" } } };
  assert.equal(pluginDefinition.safeParse({ ...manifest, tools }).success, false);
  assert.equal(pluginDefinition.safeParse({ ...manifest, tools, mcp: { url: "http://localhost:8888/mcp" } }).success, true);
  assert.ok(pluginJsonSchema().then);
});
