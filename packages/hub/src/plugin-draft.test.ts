import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { draftPluginBinding } from "./plugins/draft-tool.ts";
import { installedPlugins } from "./plugins/installed.ts";

test("bot authoring creates only a validated, inactive draft", async (t) => {
  const state = await mkdtemp(join(tmpdir(), "mux-plugin-draft-"));
  const previous = process.env.MUX_STATE_DIR;
  process.env.MUX_STATE_DIR = state;
  t.after(async () => {
    if (previous === undefined) delete process.env.MUX_STATE_DIR;
    else process.env.MUX_STATE_DIR = previous;
    await rm(state, { recursive: true, force: true });
  });
  const manifest = {
    specVersion: 1,
    id: "calendar",
    name: "Calendar",
    mcp: { url: "https://calendar.example/mcp" },
    tools: {
      lookup: { access: "read", description: "Look up appointments.", inputSchema: { type: "object" } },
    },
    skills: { scheduling: "Help plan a calendar." },
  };
  let guards = 0;
  const tool = draftPluginBinding(async (operation) => { guards++; return operation(); });
  const input = { manifestJson: JSON.stringify(manifest), skills: { scheduling: "Check travel time." } };
  assert.deepEqual(await tool.execute(input), {
    id: "calendar", enabled: false,
    nextStep: "Review the draft, then run mux plugin enable calendar on the Hub machine.",
  });
  assert.equal(guards, 1);
  const root = join(state, "plugins");
  const file = join(root, ".drafts", "calendar", "plugin.json");
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), manifest);
  assert.deepEqual(await installedPlugins(), []);
  await assert.rejects(readFile(join(root, ".reload")));
  assert.deepEqual(await tool.execute(input), { error: "A draft with this ID already exists." });
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), manifest);
});
