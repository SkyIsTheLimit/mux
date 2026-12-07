import assert from "node:assert/strict";
import { test } from "node:test";
import { createPluginRuntime } from "./runtime.ts";

test("the runtime exposes a snapshot and rejects duplicate plugin IDs", () => {
  const core = { id: "mux-core", name: "Core", read: {}, write: {} };
  const plugins = createPluginRuntime([core]);
  assert.deepEqual(plugins.getAllPlugins(), [core]);
  assert.equal(plugins.getPlugin("mux-core"), core);
  assert.equal(plugins.getPlugin("constructor"), undefined);
  assert.throws(() => createPluginRuntime([core, core]), /Duplicate plugin/);
});
