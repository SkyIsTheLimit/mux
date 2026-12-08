import type { NewTask, TaskEdit } from "@mux/protocol";
import type { muxCorePlugin } from "./internal-plugin.ts";

export const coreWorkspaceTools = {
  task_create: "createTask",
  task_update: "updateTask",
  task_delete: "deleteTask",
  task_start: "submitCodingRun",
} as const satisfies Record<string, keyof typeof muxCorePlugin.write>;

type Inputs = {
  task_create: NewTask;
  task_update: { taskId: string; changes: TaskEdit };
  task_delete: { taskId: string };
  task_start: { taskId: string; targetId?: string };
};

export type CoreWorkspaceTool = keyof typeof coreWorkspaceTools;
export type CoreWorkspaceToolInput<Name extends CoreWorkspaceTool> = Inputs[Name];
