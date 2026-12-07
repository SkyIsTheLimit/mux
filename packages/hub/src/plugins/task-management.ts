import { tasksInternalPlugin } from "@mux/tasks/internal-plugin";
import { z } from "zod";
import type { InternalPlugin } from "./contract.ts";

const id = z.uuid();
const text = z.string().trim().min(1).max(8000);
const taskStatus = z.enum(["todo", "in_progress", "completed"]);
const edit = z.object({
  title: text.max(120),
  description: text,
  projectId: id.optional(),
  worktreeId: id.optional(),
});

export const taskManagementPlugin = {
  ...tasksInternalPlugin,
  read: {
    getTask: ["Read a workspace task by ID.", z.object({ taskId: id })],
    searchTasks: [
      "Find workspace tasks to reuse, optionally by query or status.",
      z.object({
        query: text.max(200).optional(),
        status: taskStatus.optional(),
      }),
    ],
  },
  write: {
    createTask: ["Save work as a task. Does not start a coding run.", edit],
    updateTask: [
      "Edit a task’s text and status, independent of coding runs.",
      edit.partial().extend({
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
  },
} as const satisfies InternalPlugin;
