import { artifactsPlugin } from "./artifacts.ts";
import { codingAgentsPlugin } from "./coding-agents.ts";
import { chatManagementPlugin } from "./chat-management.ts";
import { taskManagementPlugin } from "./task-management.ts";

export const builtInBotPlugins = {
  tasks: taskManagementPlugin,
  chat: chatManagementPlugin,
  codingAgents: codingAgentsPlugin,
  artifacts: artifactsPlugin,
} as const;

// Keep existing tool IDs so stored bot configurations need no migration.
export const builtInBotTools = {
  ...builtInBotPlugins.tasks.read,
  ...builtInBotPlugins.tasks.write,
  ...builtInBotPlugins.chat.read,
  ...builtInBotPlugins.chat.write,
  ...builtInBotPlugins.codingAgents.read,
  ...builtInBotPlugins.codingAgents.write,
  ...builtInBotPlugins.artifacts.read,
  ...builtInBotPlugins.artifacts.write,
} as const;
