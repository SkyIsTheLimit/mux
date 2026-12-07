import assert from "node:assert/strict";
import { test } from "node:test";
import { builtInBotPlugins } from "./plugins/registry.ts";
import { createBotToolset, defaultMuxToolIds } from "./tools.ts";
import type { BotToolActions } from "./tools.ts";

test("built-in plugins classify task and chat tools without adding or renaming tool IDs", () => {
  const { tasks, chat } = builtInBotPlugins;
  assert.equal(tasks.id, "task-management");
  assert.equal(chat.id, "chat-management");
  assert.deepEqual(Object.keys(tasks.read).sort(), ["getTask", "searchTasks"]);
  assert.deepEqual(Object.keys(tasks.write).sort(), [
    "createTask", "deleteTask", "updateTask",
  ]);
  assert.deepEqual(Object.keys(chat.read), ["searchChat"]);
  assert.deepEqual(Object.keys(chat.write), ["sendMessage"]);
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
  const actions = {
    searchChat: ({ query }) => {
      calls.push(query);
      return { matches: [] };
    },
  } satisfies Partial<BotToolActions>;
  const toolset = createBotToolset(actions as BotToolActions, [
    "searchChat",
    "missingTool",
    "constructor",
  ]);

  assert.deepEqual(Object.keys(toolset), ["searchChat"]);
  const execute = toolset.searchChat?.execute;
  assert.ok(execute);
  assert.deepEqual(await execute({ query: "a test query" }, {}), { matches: [] });
  assert.deepEqual(calls, ["a test query"]);
  assert.deepEqual(
    Object.keys(createBotToolset(actions as BotToolActions, [])),
    [],
  );
});
