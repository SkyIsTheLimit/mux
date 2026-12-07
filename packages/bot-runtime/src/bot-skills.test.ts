import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { listBotSkills, loadBotSkills } from "./bot-skills.ts";
import type { BotToolActions } from "./tools.ts";

test("required skills, opt-in scopes, and per-run Markdown snapshots", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mux-skills-"));
  const previous = process.env.MUX_HUB_STATE;
  process.env.MUX_HUB_STATE = join(root, "hub");
  t.after(async () => {
    if (previous === undefined) delete process.env.MUX_HUB_STATE;
    else process.env.MUX_HUB_STATE = previous;
    await rm(root, { recursive: true, force: true });
  });

  async function writeSkill(folder: string, body: string) {
    await mkdir(folder, { recursive: true });
    await writeFile(
      join(folder, "SKILL.md"),
      `---\nname: example\ndescription: Example skill\n---\n\n${body}\n`,
    );
  }

  const shared = join(root, "skills", "review");
  await writeSkill(shared, "Shared v1");
  await writeSkill(
    join(root, "hub", "bots", "one", "skills", "review"),
    "Private instructions",
  );

  const initial = await listBotSkills("one", []);
  assert.deepEqual(
    initial.map(({ id, enabled }) => [id, enabled]),
    [
      ["builtin:mux/manage-tasks", true],
      ["builtin:mux/delegate-coding-work", true],
      ["builtin:mux/report-coding-run", true],
      ["shared:review", false],
      ["bot:review", false],
    ],
  );
  const snapshot = await loadBotSkills("one", ["shared:review"]);
  assert.match(snapshot.read("builtin:mux/report-coding-run") ?? "", /Preserve caveats/);
  assert.equal(snapshot.read("bot:review"), undefined);
  await writeSkill(shared, "Shared v2");
  assert.equal(snapshot.read("shared:review"), "Shared v1");
  assert.equal(
    (await loadBotSkills("one", ["shared:review"])).read(
      "shared:review",
    ),
    "Shared v2",
  );
  assert.deepEqual(
    (await loadBotSkills("two", ["bot:review"])).catalog.map(({ id }) => id),
    [
      "builtin:mux/manage-tasks",
      "builtin:mux/delegate-coding-work",
      "builtin:mux/report-coding-run",
    ],
  );
});

test("the model reads enabled skills on demand and event guidance does not change the configured toolset", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mux-skills-model-"));
  const previous = process.env.MUX_HUB_STATE;
  process.env.MUX_HUB_STATE = join(root, "hub");
  t.after(async () => {
    if (previous === undefined) delete process.env.MUX_HUB_STATE;
    else process.env.MUX_HUB_STATE = previous;
    await rm(root, { recursive: true, force: true });
  });
  const { createOrchestrator } = await import("./index.ts");
  const { MastraLanguageModelV2Mock, simulateReadableStream } =
    await import("@mastra/core/test-utils/llm-mock");
  let call = 0;
  const taskId = crypto.randomUUID();
  const updates: unknown[] = [];
  const toolsets: string[][] = [];
  const tools = {
    updateTask(input: Parameters<BotToolActions["updateTask"]>[0]) {
      updates.push(input);
      return { id: taskId, status: "completed" };
    },
  } as BotToolActions;
  const model = new MastraLanguageModelV2Mock({
    doStream: async ({ prompt, tools }) => {
      const input = JSON.stringify(prompt);
      const step = ++call;
      if (step === 1 || step === 3) {
        toolsets.push((tools ?? []).flatMap((tool) => tool.type === "function" ? [tool.name] : []).sort());
      }
      if (step === 1) {
        assert.match(input, /builtin:mux\/manage-tasks/);
        assert.doesNotMatch(input, /Use searchTasks to check/);
        assert.ok(
          tools?.some(
            (tool) => tool.type === "function" && tool.name === "readSkill",
          ),
        );
      } else if (step === 2) {
        assert.match(input, /Use searchTasks to check/);
      } else if (step === 3) {
        const system = prompt.filter(({ role }) => role === "system").map(({ content }) => content).join("\n");
        assert.match(system, /Follow manage-tasks for the linked task/);
        assert.doesNotMatch(system, /Worker report fixture/);
        assert.match(input, /Worker report fixture/);
        assert.deepEqual(toolsets[1], toolsets[0]);
        assert.ok(toolsets[1].includes("updateTask"));
        assert.ok(toolsets[1].includes("readSkill"));
      }
      return {
        stream: simulateReadableStream({
          chunks: [
            ...(step === 1
              ? [
                  {
                    type: "tool-call" as const,
                    toolCallId: "skill",
                    toolName: "readSkill",
                    input: '{"id":"builtin:mux/manage-tasks"}',
                  },
                ]
              : step === 3
                ? [{
                    type: "tool-call" as const,
                    toolCallId: "update",
                    toolName: "updateTask",
                    input: JSON.stringify({ taskId, status: "completed" }),
                  }]
                : [
                  { type: "text-start" as const, id: "reply" },
                  { type: "text-delta" as const, id: "reply", delta: "Done." },
                  { type: "text-end" as const, id: "reply" },
                ]),
            {
              type: "finish" as const,
              finishReason: step === 1 || step === 3 ? "tool-calls" : "stop",
              usage: { inputTokens: 3, outputTokens: 2, totalTokens: 5 },
            },
          ],
        }),
      };
    },
  });
  const botId = "test-mux";
  const skills = await loadBotSkills(botId, []);
  const reply = createOrchestrator(model, "Fixture bot.", botId, { toolIds: ["updateTask"], reasoning: null });
  for (const event of [false, true]) {
    const result = await reply({
      runId: crypto.randomUUID(),
      threadId: crypto.randomUUID(),
      project: "Fixture",
      prompt: event ? "Worker report fixture" : "Log a task.",
      messages: [],
      skills,
      tools,
      ...(event && { triggerInstructions: "Follow manage-tasks for the linked task." }),
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(result.message, "Done.");
  }
  assert.equal(call, 4);
  assert.deepEqual(updates, [{ taskId, status: "completed" }]);
});
