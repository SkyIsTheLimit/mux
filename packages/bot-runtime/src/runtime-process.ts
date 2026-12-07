import { createTool } from "@mastra/core/tools";
import type { ToolsetsInput } from "@mastra/core/agent";
import { createOrchestrator } from "./index.ts";
import type { RuntimeRequest, RuntimeResponse } from "./process-protocol.ts";

if (!process.send) throw new Error("Bot Runtime requires a Hub IPC channel.");
function send(message: RuntimeResponse) {
  if (process.connected) process.send?.(message, () => {});
}

function createRuntime() {
  const active = new Map<string, {
    controller: AbortController;
    runId: string;
    threadId: string;
    agent: ReturnType<typeof createOrchestrator>;
  }>();
  const bots = new Map<string, { version: string; agent: ReturnType<typeof createOrchestrator> }>();
  const pendingTools = new Map<string, (result: unknown) => void>();

  async function run(request: Extract<RuntimeRequest, { type: "run" }>) {
    const { id, configuration, turn, skills, tools } = request;
    const { botId, model, instructions, reasoning } = configuration;
    const version = JSON.stringify([model, instructions, reasoning]);
    const cached = bots.get(botId);
    const agent = cached?.version === version
      ? cached.agent
      : createOrchestrator(model, instructions, botId, { reasoning });
    bots.set(botId, { version, agent });
    const controller = new AbortController();
    active.set(id, { controller, runId: turn.runId, threadId: turn.threadId, agent });

    const toolsets: ToolsetsInput = {};
    const skillText = new Map(skills.map(({ id, text }) => [id, text]));
    const calls = new Set<string>();
    try {
      for (const spec of tools) {
        (toolsets[spec.group] ??= {})[spec.id] = createTool({
          id: spec.id,
          description: spec.description,
          inputSchema: spec.schema,
          execute: (input) => {
            controller.signal.throwIfAborted();
            const callId = crypto.randomUUID();
            calls.add(callId);
            return new Promise((resolve) => {
              pendingTools.set(callId, resolve);
              send({ type: "tool", id, callId, toolId: spec.id, input });
            }).finally(() => calls.delete(callId));
          },
        });
      }

      const result = await agent({
        ...turn,
        signal: controller.signal,
        toolsets,
        skills: {
          catalog: skills.map(({ id, description }) => ({ id, description })),
          read: (id) => skillText.get(id),
        },
      });
      send({ type: "runResult", id, message: result.message });
    } finally {
      active.delete(id);
      for (const callId of calls) {
        const resolve = pendingTools.get(callId);
        pendingTools.delete(callId);
        resolve?.({ error: "The bot run ended." });
      }
    }
  }

  async function handle(request: RuntimeRequest) {
    switch (request.type) {
      case "run":
        return run(request);
      case "abort":
        active.get(request.id)?.controller.abort();
        return;
      case "toolResult": {
        const resolve = pendingTools.get(request.id);
        pendingTools.delete(request.id);
        resolve?.(request.result);
        return;
      }
      case "steer": {
        const task = [...active.values()].find(
          ({ runId, threadId }) => runId === request.runId && threadId === request.threadId,
        );
        const delivered = task
          ? await task.agent.steer(request.runId, request.threadId, request.message, request.attachments)
          : false;
        send({ type: "steerResult", id: request.id, delivered });
      }
    }
  }
  return handle;
}

const handle = createRuntime();
process.on("message", (request: RuntimeRequest) => {
  void handle(request).catch((error: unknown) => {
    send({
      type: "error",
      id: request.id,
      message: error instanceof Error ? error.message : "Bot Runtime failed.",
    });
  });
});
process.on("disconnect", () => process.exit(0));
