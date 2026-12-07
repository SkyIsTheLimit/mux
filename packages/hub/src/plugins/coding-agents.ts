import { z } from "zod";
import type { InternalPlugin } from "./contract.ts";

const id = z.uuid();
const text = z.string().trim().min(1).max(8000);

export const codingAgentsPlugin = {
  id: "coding-agents",
  name: "Coding Agents",
  read: {
    getCodingRuns: [
      "List the coding runs for a task, optionally filtered by run state.",
      z.object({
        taskId: id,
        status: z
          .enum([
            "queued",
            "running",
            "completed",
            "stopped",
            "failed",
            "interrupted",
          ])
          .optional(),
      }),
    ],
  },
  write: {
    submitCodingRun: [
      "Explicitly submit a task linked to the correct worktree for coding now.",
      z.object({ taskId: id }),
    ],
    steerCodingRun: [
      "Steer an existing active coding run by exact run ID.",
      z.object({ runId: id, message: text }),
    ],
    followUpCodingRun: [
      "Queue a follow-up on an existing active coding run by exact run ID.",
      z.object({ runId: id, message: text }),
    ],
    abortCodingRun: [
      "Abort an existing coding run by exact run ID.",
      z.object({ runId: id }),
    ],
  },
} as const satisfies InternalPlugin;
