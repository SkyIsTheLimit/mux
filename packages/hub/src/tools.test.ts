import assert from "node:assert/strict";
import { test } from "node:test";
import { pluginDefinition } from "@mux/plugins/api";
import { internalPluginTools, muxCorePlugin } from "./plugins/registry.ts";
import { createBotToolset, createHubToolBindings, defaultMuxToolIds } from "./tools.ts";
import type { BotToolActions } from "./tools.ts";

test("Mux Core classifies tools without adding or renaming tool IDs", () => {
  assert.equal(muxCorePlugin.id, "mux-core");
  assert.deepEqual(Object.keys(internalPluginTools), [
    ...Object.keys(muxCorePlugin.read),
    ...Object.keys(muxCorePlugin.write),
  ]);
  assert.deepEqual(Object.keys(muxCorePlugin.read).sort(), [
    "getArtifact", "getCodingRuns", "getTask", "searchChat", "searchTasks",
  ]);
  assert.deepEqual(Object.keys(muxCorePlugin.write).sort(), [
    "abortCodingRun", "createArtifact", "createTask", "deleteArtifact",
    "deleteTask", "followUpCodingRun", "sendMessage", "steerCodingRun",
    "submitCodingRun", "updateArtifact", "updateTask",
  ]);
  assert.deepEqual([...defaultMuxToolIds].sort(), [
    "abortCodingRun",
    "createArtifact",
    "createTask",
    "deleteArtifact",
    "deleteTask",
    "followUpCodingRun",
    "getArtifact",
    "getCodingRuns",
    "getProject",
    "getTask",
    "getWorkspace",
    "listProjects",
    "searchChat",
    "searchTasks",
    "sendMessage",
    "steerCodingRun",
    "submitCodingRun",
    "updateArtifact",
    "updateTask",
  ]);
});

test("bot tool grants still determine which plugin actions can run", async () => {
  const calls: string[] = [];
  const actions: Partial<BotToolActions> = {
    searchChat: ({ query }) => {
      calls.push(query);
      return { matches: [] };
    },
    getCodingRuns: () => [],
    getArtifact: () => null,
  };
  const toolset = createBotToolset(actions as BotToolActions, [
    "searchChat",
    "getCodingRuns",
    "getArtifact",
    "missingTool",
    "constructor",
  ]);

  assert.deepEqual(Object.keys(toolset), [
    "searchChat",
    "getCodingRuns",
    "getArtifact",
  ]);
  const execute = toolset.searchChat?.execute;
  assert.ok(execute);
  assert.deepEqual(await execute({ query: "a test query" }, {}), {
    matches: [],
  });
  assert.deepEqual(calls, ["a test query"]);
  assert.deepEqual(
    Object.keys(createBotToolset(actions as BotToolActions, [])),
    [],
  );
});

test("runtime tool bindings validate input and expose only granted tools", async () => {
  let calls = 0;
  const actions: Partial<BotToolActions> = {
    getTask: () => { calls += 1; return null; },
  };
  const bindings = createHubToolBindings(actions as BotToolActions, ["getTask", "unknown"]);
  assert.deepEqual(bindings.map(({ id }) => id), ["getTask"]);
  const [binding] = bindings;
  assert.deepEqual(await binding.execute({ taskId: "invalid" }), { error: "Invalid tool arguments." });
  assert.equal(calls, 0);
  assert.equal(await binding.execute({ taskId: crypto.randomUUID() }), null);
  assert.equal(calls, 1);
});

test("an MCP plugin declares connection information and classified tool names only", () => {
  const manifest = {
    specVersion: 1,
    id: "calendar",
    name: "Calendar",
    mcp: { url: "https://calendar.example/mcp" },
    tools: {
      listEvents: { access: "read", description: "List events.", inputSchema: { type: "object" } },
      createEvent: { access: "write", description: "Create an event.", inputSchema: { type: "object" } },
    },
  };
  assert.deepEqual(pluginDefinition.parse(manifest), manifest);
  assert.equal(
    pluginDefinition.safeParse({ ...manifest, ui: "index.tsx" }).success,
    false,
  );
  assert.equal(
    pluginDefinition.safeParse({
      ...manifest,
      specVersion: 2,
    }).success,
    false,
  );
});
