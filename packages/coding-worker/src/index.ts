import type {
  CodingArtifact,
  Control,
  Run,
  RunContinuation,
  WebSearch,
} from "@mux/protocol";
import { openCodingSession } from "./session.ts";
export { listCodingModels, readPiSession, readRawPiSession } from "./session.ts";

export function startPi({
  folder,
  model,
  run,
  artifactUrl,
  publishArtifact,
  searchWeb,
  onFinish,
  onProgress,
  continuation,
}: {
  folder: string;
  artifactUrl?: string;
  publishArtifact?: (file: CodingArtifact) => string | undefined;
  model?: string;
  searchWeb?: WebSearch;
  run: Run;
  continuation?: RunContinuation;
  onFinish?: (run: Run) => void;
  onProgress?: (run: Run) => void;
}) {
  let stopped = false;
  let started = false;
  let modelFailed = false;
  const ready = openCodingSession(
    folder,
    run.id,
    model,
    artifactUrl,
    publishArtifact,
    Boolean(continuation),
    searchWeb,
    continuation?.model,
  );
  const event = (text: string) => {
    if (run.events.length < 200) {
      run.events.push(text);
      onProgress?.(run);
    }
  };
  const finish = (
    status: Exclude<Run["status"], "running">,
    result?: string,
  ) => {
    if (run.status !== "running") return;
    clearTimeout(timeout);
    run.status = status;
    if (result) run.result = result;
    event(
      status === "completed"
        ? "Agent finished"
        : status === "stopped"
          ? "Agent stopped"
          : "Agent failed",
    );
    onFinish?.(run);
  };
  const timeout = setTimeout(
    () => {
      finish("failed", "The agent did not finish within 15 minutes.");
      if (started)
        void ready
          .then(({ session }) => session.abort())
          .catch(() => undefined);
    },
    15 * 60 * 1000,
  );
  void ready
    .then(async ({ session }) => {
      if (run.status !== "running") {
        session.dispose();
        return;
      }
      started = true;
      const unsubscribe = session.subscribe((record) => {
        if (run.status !== "running") return;
        if (record.type === "agent_start" && stopped) void session.abort();
        if (record.type === "tool_execution_start") event(record.toolName);
        if (record.type === "agent_settled" && record.aborted) stopped = true;
        if (
          record.type === "message_end" &&
          record.message.role === "assistant"
        ) {
          modelFailed = record.message.stopReason === "error";
          const result = record.message.content
            .filter((part) => part.type === "text")
            .map((part) => part.text)
            .join("\n");
          if (result) run.result = result.slice(0, 16000);
        }
      });
      try {
        if (!stopped) {
          event(
            continuation
              ? "Coding agent continued"
              : "Coding agent started on the selected Satellite",
          );
          await session.prompt(continuation?.message ?? run.prompt, {
            images: continuation?.attachments?.map(({ mimeType, base64 }) => ({
              type: "image" as const,
              mimeType,
              data: base64,
            })),
          });
          // agent_end can precede retries, compaction, and queued follow-ups.
          await session.waitForIdle();
        }
        if (stopped) finish("stopped");
        else if (modelFailed)
          finish(
            "failed",
            "The coding agent reported a model error. Check the model configuration and try again.",
          );
        else finish("completed");
      } finally {
        unsubscribe();
        session.dispose();
      }
    })
    .catch(() => {
      if (stopped) finish("stopped");
      else
        finish(
          "failed",
          "The coding agent could not run the task. Check its model configuration and session directory.",
        );
    });
  return (command: Control) => {
    if (run.status !== "running" || command.action === "continue") return;
    if (command.action === "stop") {
      stopped = true;
      if (!started) {
        finish("stopped");
        return;
      }
    }
    void ready
      .then(async ({ session }) => {
        if (run.status !== "running") return;
        if (command.action === "stop") {
          await session.abort();
          return;
        }
        const images = command.attachments?.map(({ mimeType, base64 }) => ({
          type: "image" as const,
          mimeType,
          data: base64,
        }));
        if (command.action === "steer")
          await session.steer(command.message, images);
        else await session.followUp(command.message, images);
      })
      .catch(() => event("The coding agent rejected the run control"));
  };
}
