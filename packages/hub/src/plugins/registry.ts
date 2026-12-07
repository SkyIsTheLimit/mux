import { coreInternalPlugin } from "@mux/core/internal-plugin";
import { taskTools } from "./task-management.ts";
import { chatTools } from "./chat-management.ts";
import { codingAgentTools } from "./coding-agents.ts";
import { artifactTools } from "./artifacts.ts";
import type { InternalPlugin } from "./contract.ts";

export const muxCorePlugin = {
  ...coreInternalPlugin,
  read: {
    ...taskTools.read,
    ...chatTools.read,
    ...codingAgentTools.read,
    ...artifactTools.read,
  },
  write: {
    ...taskTools.write,
    ...chatTools.write,
    ...codingAgentTools.write,
    ...artifactTools.write,
  },
} as const satisfies InternalPlugin;

export const internalPluginTools = {
  ...muxCorePlugin.read,
  ...muxCorePlugin.write,
} as const;
