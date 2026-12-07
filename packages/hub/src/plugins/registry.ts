import { artifactsPlugin } from "./artifacts.ts";
import { codingAgentsPlugin } from "./coding-agents.ts";
import { chatManagementPlugin } from "./chat-management.ts";
import { taskManagementPlugin } from "./task-management.ts";

export const internalPlugins = {
  tasks: taskManagementPlugin,
  chat: chatManagementPlugin,
  codingAgents: codingAgentsPlugin,
  artifacts: artifactsPlugin,
} as const;

// Keep existing tool IDs so stored bot configurations need no migration.
export const internalPluginTools = {
  ...internalPlugins.tasks.read,
  ...internalPlugins.tasks.write,
  ...internalPlugins.chat.read,
  ...internalPlugins.chat.write,
  ...internalPlugins.codingAgents.read,
  ...internalPlugins.codingAgents.write,
  ...internalPlugins.artifacts.read,
  ...internalPlugins.artifacts.write,
} as const;
