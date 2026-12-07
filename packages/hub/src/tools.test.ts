import assert from "node:assert/strict";
import { test } from "node:test";
import { pluginDefinition } from "./plugins/contract.ts";
import { internalPlugins } from "./plugins/registry.ts";
import { createBotToolset, defaultMuxToolIds } from "./tools.ts";
import type { BotToolActions } from "./tools.ts";

test("internal plugins classify tools without adding or renaming tool IDs", () => {
  const { tasks, chat, codingAgents, artifacts } = internalPlugins;
  assert.equal(tasks.id, "task-management");
  assert.equal(chat.id, "chat-management");
  assert.deepEqual(Object.keys(tasks.read).sort(), ["getTask", "searchTasks"]);
  assert.deepEqual(Object.keys(tasks.write).sort(), [
    "createTask",
    "deleteTask",
    "updateTask",
  ]);
  assert.deepEqual(Object.keys(chat.read), ["searchChat"]);
  assert.deepEqual(Object.keys(chat.write), ["sendMessage"]);
  assert.equal(codingAgents.id, "coding-agents");
  assert.deepEqual(Object.keys(codingAgents.read), ["getCodingRuns"]);
  assert.deepEqual(Object.keys(codingAgents.write).sort(), [
    "abortCodingRun",
    "followUpCodingRun",
    "steerCodingRun",
    "submitCodingRun",
  ]);
  assert.equal(artifacts.id, "artifacts");
  assert.deepEqual(Object.keys(artifacts.read), ["getArtifact"]);
  assert.deepEqual(Object.keys(artifacts.write).sort(), [
    "createArtifact",
    "deleteArtifact",
    "updateArtifact",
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

test("an MCP plugin declares connection information and classified tool names only", () => {
  const manifest = {
    id: "calendar",
    name: "Calendar",
    mcp: { url: "https://calendar.example/mcp" },
    tools: { read: ["listEvents"], write: ["createEvent"] },
  };
  assert.deepEqual(pluginDefinition.parse(manifest), manifest);
  assert.equal(
    pluginDefinition.safeParse({ ...manifest, ui: "index.tsx" }).success,
    false,
  );
  assert.equal(
    pluginDefinition.safeParse({
      ...manifest,
      tools: { read: ["listEvents"], write: ["listEvents"] },
    }).success,
    false,
  );
});
