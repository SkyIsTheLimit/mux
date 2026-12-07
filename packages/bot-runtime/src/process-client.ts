import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { MuxTurn } from "./index.ts";
import type { RuntimeRequest, RuntimeResponse, ToolBinding } from "./process-protocol.ts";

export type { ToolBinding } from "./process-protocol.ts";
type PendingRun = {
  accept: (response: RuntimeResponse) => void;
  fail: (error: Error) => void;
  tools?: Map<string, ToolBinding>;
};

function startRuntimeProcess() {
  const child = fork(fileURLToPath(new URL("./runtime-process.ts", import.meta.url)), [], {
    execArgv: [],
    stdio: ["ignore", "inherit", "inherit", "ipc"],
    serialization: "advanced",
  });
  const pending = new Map<string, PendingRun>();

  function failPending(error: Error) {
    for (const entry of pending.values()) entry.fail(error);
    pending.clear();
  }

  function send(message: RuntimeRequest, onError?: (error: Error) => void) {
    if (!child.connected) {
      onError?.(new Error("Bot Runtime is disconnected."));
      return;
    }
    child.send(message, (error) => {
      if (error) onError?.(error);
    });
  }

  async function runTool(response: Extract<RuntimeResponse, { type: "tool" }>) {
    const tool = pending.get(response.id)?.tools?.get(response.toolId);
    let result: unknown;
    try {
      result = tool ? await tool.execute(response.input) : { error: "Tool is not available for this run." };
    } catch (error) {
      result = { error: error instanceof Error ? error.message : "Tool failed." };
    }
    send({ type: "toolResult", id: response.callId, result });
  }

  child.on("message", (response: RuntimeResponse) => {
    if (response.type === "tool") {
      void runTool(response);
      return;
    }
    pending.get(response.id)?.accept(response);
  });
  child.on("error", failPending);
  child.on("disconnect", () => failPending(new Error("Bot Runtime disconnected.")));

  function request(message: RuntimeRequest, signal?: AbortSignal, tools?: ToolBinding[]) {
    signal?.throwIfAborted();
    const { id } = message;
    let abort: (() => void) | undefined;
    return new Promise<RuntimeResponse>((resolve, reject) => {
      const fail = (error: Error) => { pending.delete(id); reject(error); };
      abort = () => {
        send({ type: "abort", id });
        fail(new Error("Bot run was aborted."));
      };
      signal?.addEventListener("abort", abort, { once: true });
      pending.set(id, {
        accept(response) {
          pending.delete(id);
          if (response.type === "error") reject(new Error(response.message));
          else resolve(response);
        },
        fail,
        tools: tools && new Map(tools.map((tool) => [tool.id, tool])),
      });
      send(message, fail);
    }).finally(() => {
      if (abort) signal?.removeEventListener("abort", abort);
    });
  }
  return {
    request,
    connected: () => child.connected,
    async stop() {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
      if (child.connected) child.disconnect();
      await exited;
    },
  };
}

let runtime: ReturnType<typeof startRuntimeProcess> | undefined;
const getRuntime = () => runtime?.connected() ? runtime : (runtime = startRuntimeProcess());

export async function stopBotRuntime() {
  const current = runtime;
  runtime = undefined;
  await current?.stop();
}

export function createBotRuntimeClient(model: string, instructions: string, botId: string, { reasoning }: { reasoning: string | null }) {
  const configuration = { model, instructions, botId, reasoning };
  return Object.assign(async ({ signal, skills, toolsets: _toolsets, toolBindings, ...turn }: MuxTurn) => {
    const response = await getRuntime().request({
      type: "run",
      id: crypto.randomUUID(),
      configuration,
      turn,
      tools: (toolBindings ?? []).map(({ execute: _execute, ...tool }) => tool),
      skills: skills?.catalog.map(({ id, description }) => ({ id, description, text: skills.read(id) })) ?? [],
    }, signal, toolBindings);
    if (response.type !== "runResult") throw new Error("Bot Runtime returned an unexpected response.");
    return { message: response.message };
  }, {
    async steer(runId: string, threadId: string, message: string, attachments?: MuxTurn["attachments"]) {
      if (!runtime?.connected()) return false;
      const response = await runtime.request({ type: "steer", id: crypto.randomUUID(), runId, threadId, message, attachments }, AbortSignal.timeout(5000)).catch(() => undefined);
      return response?.type === "steerResult" && response.delivered;
    },
  });
}
