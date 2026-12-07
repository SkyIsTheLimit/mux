import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createBotRuntimeClient, stopBotRuntime } from "./process-client.ts";
import { readBotRunTrace } from "./trace.ts";

test("Bot Runtime completes a model turn and calls a Hub tool over IPC", { timeout: 20_000 }, async (t) => {
  const state = await mkdtemp(join(tmpdir(), "mux-runtime-ipc-"));
  const requests: Record<string, unknown>[] = [];
  let notifyBlocked: () => void = () => {};
  const blocked = new Promise<void>((resolve) => { notifyBlocked = resolve; });
  const provider = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(JSON.parse(body));
    if (requests.length === 3) {
      notifyBlocked();
      return;
    }
    const tool = requests.length === 1;
    const block = tool
      ? { type: "tool_use", id: "toolu_fixture", name: "lookup", input: {} }
      : { type: "text", text: "" };
    const delta = tool
      ? { type: "input_json_delta", partial_json: '{"id":"fixture"}' }
      : { type: "text_delta", text: "The result is ready." };
    const events = [
      { type: "message_start", message: { id: "msg_fixture", type: "message", role: "assistant", model: "claude-sonnet-4-6", content: [], stop_reason: null, usage: { input_tokens: 17, output_tokens: 1 } } },
      { type: "content_block_start", index: 0, content_block: block },
      { type: "content_block_delta", index: 0, delta },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: tool ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 4 } },
      { type: "message_stop" },
    ];
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    for (const event of events) res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    res.end();
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  const address = provider.address();
  assert.ok(address && typeof address === "object");
  const environment = {
    MUX_HUB_STATE: state,
    ANTHROPIC_API_KEY: "test-only",
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${address.port}/v1`,
  };
  const before = Object.keys(environment).map((name) => [name, process.env[name]] as const);
  Object.assign(process.env, environment);
  t.after(async () => {
    await stopBotRuntime();
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
    for (const [name, value] of before) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(state, { force: true, recursive: true });
  });
  const botId = crypto.randomUUID();
  const runId = crypto.randomUUID();
  const calls: unknown[] = [];
  const decide = createBotRuntimeClient("anthropic/claude-sonnet-4-6", "Answer the test.", botId, { reasoning: null });
  const result = await decide({
    runId,
    threadId: crypto.randomUUID(),
    project: "Fixture",
    prompt: "Fetch the fixture.",
    messages: [],
    signal: AbortSignal.timeout(15_000),
    toolBindings: [{
      id: "lookup",
      group: "mux",
      description: "Look up a fixture by ID.",
      schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      async execute(input) {
        calls.push(input);
        return { found: true };
      },
    }],
  });
  assert.deepEqual(result, { message: "The result is ready." });
  assert.deepEqual(calls, [{ id: "fixture" }]);
  assert.equal(requests.length, 2);
  assert.match(JSON.stringify(requests[1]), /found/);
  assert.ok(readBotRunTrace(botId, runId).length > 0);

  const controller = new AbortController();
  const inFlight = decide({
    runId: crypto.randomUUID(),
    threadId: crypto.randomUUID(),
    project: "Fixture",
    prompt: "Wait for cancellation.",
    messages: [],
    signal: controller.signal,
  });
  const rejected = assert.rejects(inFlight, /aborted/);
  await blocked;
  controller.abort();
  await rejected;

  const next = await decide({
    runId: crypto.randomUUID(),
    threadId: crypto.randomUUID(),
    project: "Fixture",
    prompt: "Respond after cancellation.",
    messages: [],
    signal: AbortSignal.timeout(5000),
  });
  assert.deepEqual(next, { message: "The result is ready." });
});
