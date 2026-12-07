import { z } from "zod";

const id = z.uuid();
const text = z.string().trim().min(1).max(8000);
const taskStatus = z.enum(["todo", "in_progress", "completed"]);
const taskEdit = z.object({
  title: text.max(120),
  description: text,
  projectId: id.optional(),
  worktreeId: id.optional(),
});
const artifact = z.object({
  filename: z.string().trim().min(1).max(180),
  text: z.string().min(1).max(32000),
});

export const muxCorePlugin = {
  id: "mux-core",
  name: "Mux Core",
  skillIds: [
    "builtin:mux/manage-tasks",
    "builtin:mux/delegate-coding-work",
    "builtin:mux/report-coding-run",
  ],
  read: {
    getTask: ["Read a workspace task by ID.", z.object({ taskId: id })],
    searchTasks: [
      "Find workspace tasks to reuse, optionally by query or status.",
      z.object({
        query: text.max(200).optional(),
        status: taskStatus.optional(),
      }),
    ],
    searchChat: [
      "Fuzzy-search prior messages in this chat.",
      z.object({ query: text.max(200) }),
    ],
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
    getArtifact: [
      "Read a workspace artifact and its text if available.",
      z.object({ artifactId: id }),
    ],
  },
  write: {
    createTask: ["Save work as a task. Does not start a coding run.", taskEdit],
    updateTask: [
      "Edit a task’s text and status, independent of coding runs.",
      taskEdit.partial().extend({
        taskId: id,
        status: taskStatus.optional(),
        projectId: id.nullable().optional(),
        worktreeId: id.nullable().optional(),
      }),
    ],
    deleteTask: [
      "Delete a workspace task when the user asks.",
      z.object({ taskId: id }),
    ],
    sendMessage: [
      "Send a message to the current chat immediately.",
      z.object({ message: text }),
    ],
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
    createArtifact: ["Publish a new text file artifact.", artifact],
    updateArtifact: [
      "Replace an existing text artifact with new contents.",
      artifact.extend({ artifactId: id }),
    ],
    deleteArtifact: [
      "Delete a workspace artifact when the user asks.",
      z.object({ artifactId: id }),
    ],
  },
} as const;
