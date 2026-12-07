import { createHubToolsets } from "./tools.ts";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createOrchestrator } from "@mux/bot-runtime";
import type { BotToolActions } from "./tools.ts";

test("a chat bot can search for and cite a public source", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "mux-bot-search-"));
  process.env.MUX_HUB_STATE = directory;
  t.after(() => rm(directory, { recursive: true, force: true }));
  const { MastraLanguageModelV2Mock, simulateReadableStream } =
    await import("@mastra/core/test-utils/llm-mock");
  const url = "https://nodejs.org/api/stream.html";
  const queries: string[] = [];
  let calls = 0;
  const model = new MastraLanguageModelV2Mock({
    doStream: async ({ tools }) => {
      assert.ok(
        tools?.some(
          (item) => item.type === "function" && item.name === "searchWeb",
        ),
      );
      const first = ++calls === 1;
      return {
        stream: simulateReadableStream({
          chunks: [
            ...(first
              ? ([
                  {
                    type: "tool-call",
                    toolCallId: "search",
                    toolName: "searchWeb",
                    input: '{"query":"Node.js streams"}',
                  },
                  {
                    type: "finish",
                    finishReason: "tool-calls",
                    usage: { inputTokens: 5, outputTokens: 5, totalTokens: 10 },
                  },
                ] as const)
              : ([
                  { type: "text-start", id: "reply" },
                  {
                    type: "text-delta",
                    id: "reply",
                    delta: "See the [Node.js stream docs](" + url + ").",
                  },
                  { type: "text-end", id: "reply" },
                  {
                    type: "finish",
                    finishReason: "stop",
                    usage: { inputTokens: 5, outputTokens: 5, totalTokens: 10 },
                  },
                ] as const)),
          ],
        }),
      };
    },
  });
  const bot = createOrchestrator(model, undefined, crypto.randomUUID(), {
    reasoning: null,
  });
  const tools = {
    searchWeb({ query }: { query: string }) {
      queries.push(query);
      return {
        results: [{ title: "Streams", url, snippet: "Node.js streams" }],
      };
    },
  } as BotToolActions;
  const reply = await bot({
    runId: crypto.randomUUID(),
    threadId: crypto.randomUUID(),
    project: "Research",
    messages: [{ role: "user", content: "Find the Node.js stream docs." }],
    signal: AbortSignal.timeout(15000),
    toolsets: createHubToolsets(tools, []),
  });
  assert.deepEqual(queries, ["Node.js streams"]);
  assert.ok(reply.message.includes(url));
});
