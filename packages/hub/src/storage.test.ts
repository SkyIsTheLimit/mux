import { createHubToolsets } from "./tools.ts";
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { createMockModel } from "@mastra/core/test-utils/llm-mock";
import { createOrchestrator } from "@mux/bot-runtime";

test("a provider stream error rejects the bot run instead of returning an empty reply", async (t) => {
  const state = await mkdtemp(join(tmpdir(), "mux-bot-error-"));
  t.after(() => rm(state, { recursive: true, force: true }));
  const previous = process.env.MUX_HUB_STATE;
  process.env.MUX_HUB_STATE = state;
  t.after(() => {
    if (previous === undefined) delete process.env.MUX_HUB_STATE;
    else process.env.MUX_HUB_STATE = previous;
  });
  const { MastraLanguageModelV2Mock, simulateReadableStream } =
    await import("@mastra/core/test-utils/llm-mock");
  const model = new MastraLanguageModelV2Mock({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "error", error: new Error("Provider rejected credentials") },
        ],
      }),
    }),
  });
  const bot = createOrchestrator(model, undefined, crypto.randomUUID());
  await assert.rejects(
    bot({
      runId: crypto.randomUUID(),
      threadId: crypto.randomUUID(),
      project: "Fixture",
      prompt: "Hi",
      messages: [],
      signal: AbortSignal.timeout(15000),
    }),
    /Provider rejected credentials/,
  );
});

test("one local Mastra database persists native traces keyed by Mux bot runs", async (t) => {
  const state = await mkdtemp(join(tmpdir(), "mux-bot-"));
  t.after(() => rm(state, { recursive: true, force: true }));
  const original = process.env.MUX_STATE_DIR;
  process.env.MUX_STATE_DIR = state;
  t.after(() => {
    if (original === undefined) delete process.env.MUX_STATE_DIR;
    else process.env.MUX_STATE_DIR = original;
  });
  const botId = crypto.randomUUID();
  const model = createMockModel({
    mockText: "Ready",
  });
  const decide = createOrchestrator(model, "Answer the fixture.", botId);
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  for (const [index, runId] of ids.entries()) {
    const output = await decide({
      runId,
      threadId: botId,
      project: "Fixture",
      ...(index === 0
        ? { messages: [{ role: "user", content: "fixture-private-transcript" }] }
        : { messages: [], prompt: "fixture-private-transcript" }),
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(output.message, "Ready");
  }
  const directory = join(state, "hub", "bots", botId);
  assert.deepEqual(
    (await readdir(directory)).filter((name) => name.endsWith(".db")),
    ["bot.db"],
  );
  const db = new DatabaseSync(join(directory, "bot.db"), {
    readOnly: true,
  });
  try {
    for (const id of ids) {
      const rows = db
        .prepare("SELECT * FROM mastra_ai_spans WHERE traceId = ?")
        .all(id.replaceAll("-", ""));
      assert.ok(rows.length > 0);
      assert.ok(
        rows.some((row) => row.endedAt && row.runId === id),
        JSON.stringify(rows[0]),
      );
      assert.ok(!JSON.stringify(rows).includes("fixture-private-transcript"));
    }
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM mastra_messages").get()?.n,
      0,
    );
  } finally {
    db.close();
  }
});

test("a native Mux bot run executes an explicit coding-run tool and returns its result", async (t) => {
  const state = await mkdtemp(join(tmpdir(), "mux-bot-tools-"));
  t.after(() => rm(state, { recursive: true, force: true }));
  const previous = process.env.MUX_HUB_STATE;
  process.env.MUX_HUB_STATE = state;
  t.after(() => {
    if (previous === undefined) delete process.env.MUX_HUB_STATE;
    else process.env.MUX_HUB_STATE = previous;
  });
  const { MastraLanguageModelV2Mock, simulateReadableStream } =
    await import("@mastra/core/test-utils/llm-mock");
  const taskId = crypto.randomUUID();
  const deliveries: string[] = [];
  let callCount = 0;
  const model = new MastraLanguageModelV2Mock({
    doStream: async ({ tools }) => {
      const first = ++callCount === 1;
      assert.deepEqual(
        tools?.flatMap((tool) => tool.type === "function" ? [tool.name] : []),
        ["submitCodingRun"],
      );
      return {
        stream: simulateReadableStream({
          chunks: [
            ...(first
              ? [
                  {
                    type: "tool-call" as const,
                    toolCallId: "call1",
                    toolName: "submitCodingRun",
                    input: JSON.stringify({ taskId }),
                  },
                ]
              : [
                  { type: "text-start" as const, id: "reply" },
                  {
                    type: "text-delta" as const,
                    id: "reply",
                    delta: "Queued.",
                  },
                  { type: "text-end" as const, id: "reply" },
                ]),
            {
              type: "finish" as const,
              finishReason: first ? "tool-calls" : "stop",
              usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
            },
          ],
        }),
      };
    },
  });
  const bot = createOrchestrator(model, undefined, crypto.randomUUID(), {
    reasoning: null,
  });
  const actions = new Proxy(
    {
      submitCodingRun: ({ taskId: id }: { taskId: string }) => {
        deliveries.push(id);
        return { status: "queued" };
      },
    },
    {
      get: (target, name) =>
        name === "searchWeb"
          ? undefined
          : target[name as keyof typeof target] ??
            (() => {
              throw new Error("Unexpected tool");
            }),
    },
  );
  const result = await bot({
    runId: crypto.randomUUID(),
    threadId: crypto.randomUUID(),
    project: "Fixture",
    messages: [{ role: "user", content: "Start the chosen task." }],
    signal: AbortSignal.timeout(15000),
    toolsets: createHubToolsets(actions as import("./tools.ts").BotToolActions, ["submitCodingRun"]),
  });
  assert.deepEqual(deliveries, [taskId]);
  assert.equal(result.message, "Queued.");
});
