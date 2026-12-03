import type { CodingArtifact, Control, Run, RunRequest, WebSearch } from "@mux/protocol";
import type { openRunState } from "./state.ts";
import { createRunArtifacts } from "./artifacts.ts";
import type { startPi } from "@mux/coding-worker";

export function createRuns({
  start,
  includesWorktree,
  model,
  port,
  publishKey,
  storage,
  capacity,
  report,
  searchWeb,
}: {
  start: typeof startPi;
  includesWorktree: (path: string) => boolean;
  model?: string;
  port?: number;
  publishKey?: string;
  storage?: ReturnType<typeof openRunState>;
  capacity?: number;
  report?: (run: Run) => void;
  searchWeb?: WebSearch;
}) {
  const prior = storage?.initial;
  const runs: Run[] =
    prior?.runs.map((run) =>
      run.status === "running"
        ? {
            ...run,
            status: "interrupted",
            result:
              "The Satellite stopped during this run. Check its native session before retrying.",
          }
        : run,
    ) ?? [];
  const waiting = prior?.waiting ?? [];
  const artifacts = createRunArtifacts(prior?.publications);
  const active = new Map<
    string,
    { send: ReturnType<typeof startPi>; finished: Promise<void> }
  >();
  let stopping = false;
  function persist() {
    storage?.save({
      runs,
      waiting,
      publications: artifacts.snapshot(),
    });
  }

  function publish(id: string, input: CodingArtifact) {
    const result = artifacts.publish(id, input, active.has(id));
    if (result.kind === "published") persist();
    return result;
  }

  function pump() {
    while (!stopping && active.size < (capacity ?? 1)) {
      const request = waiting.shift();
      if (!request) return;
      const run = runs.find(({ id }) => id === request.id);
      if (!run) continue;
      const { id } = run;
      const { promise: finished, resolve } = Promise.withResolvers<void>();
      const artifactUrl = port
        ? new URL(`http://127.0.0.1:${port}/runs/${id}/artifacts`)
        : undefined;
      if (artifactUrl && publishKey)
        artifactUrl.searchParams.set("key", publishKey);
      const complete = () => {
        active.delete(id);
        persist();
        report?.(run);
        resolve();
        queueMicrotask(pump);
      };
      run.status = "running";
      persist();
      report?.(run);
      active.set(id, { finished, send: () => {} });
      try {
        const send = start({
          folder: request.localPath,
          model,
          run,
          onFinish: complete,
          onProgress: report,
          searchWeb,
          artifactUrl: artifactUrl?.href,
          continuation: request.continuation,
          publishArtifact: storage
            ? (file) => {
                const result = publish(id, file);
                return result.kind === "published" ? result.id : undefined;
              }
            : undefined,
        });
        const slot = active.get(id);
        if (slot) slot.send = send;
      } catch {
        run.status = "failed";
        run.result = "The coding agent could not start the task.";
        complete();
      }
    }
  }

  persist();
  for (const run of runs) if (run.status !== "queued") report?.(run);
  // Recovered requests are already assigned and persisted by this Satellite.
  queueMicrotask(pump);

  return {
    read: () =>
      runs.slice(0, 30).map((run) => ({
        ...run,
        artifactIds: artifacts.ids(run.id),
      })),
    has: (id: string) => runs.some((run) => run.id === id),
    publish,
    artifact: artifacts.read,
    create(request: RunRequest) {
      const { id, prompt, localPath, taskId } = request;
      const existing = runs.find((run) => run.id === id);
      const continuation = request.continuation;
      if (
        existing &&
        (!continuation || existing.continuationId === continuation.id)
      )
        return { kind: "existing", run: existing } as const;
      if (
        continuation &&
        (!existing ||
          existing.status !== "completed" ||
          (existing.continuationId ?? null) !== continuation.previousId ||
          existing.taskId !== taskId)
      )
        return { kind: "not-continuable" } as const;
      if (stopping || (!capacity && active.size))
        return { kind: "busy" } as const;
      if (!includesWorktree(localPath))
        return { kind: "unregistered" } as const;
      const run: Run = {
        id,
        prompt: existing?.prompt ?? prompt,
        taskId,
        status: "queued",
        result: "",
        events: existing ? [...existing.events] : [],
        ...(continuation && { continuationId: continuation.id }),
      };
      if (existing) runs.splice(runs.indexOf(existing), 1);
      runs.unshift(run);
      waiting.push(request);
      persist();
      pump();
      return { kind: "started", run } as const;
    },
    control(id: string, command: Control) {
      const run = runs.find((entry) => entry.id === id);
      if (
        !run ||
        command.action === "continue" ||
        (command.continuationId !== undefined &&
          command.continuationId !== (run.continuationId ?? null))
      )
        return false;
      const slot = active.get(id);
      if (slot) {
        slot.send(command);
        return true;
      }
      const index = waiting.findIndex((request) => request.id === id);
      if (command.action !== "stop" || index < 0) return false;
      waiting.splice(index, 1);
      run.status = "stopped";
      persist();
      report?.(run);
      return true;
    },
    async stop() {
      stopping = true;
      const slots = [...active.values()];
      for (const slot of slots) slot.send({ action: "stop" });
      await Promise.all(slots.map((slot) => slot.finished));
    },
  };
}
