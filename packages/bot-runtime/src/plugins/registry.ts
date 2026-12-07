import { chatManagementPlugin } from "./chat-management.ts";
import { taskManagementPlugin } from "./task-management.ts";

export const builtInBotPlugins = {
  tasks: taskManagementPlugin,
  chat: chatManagementPlugin,
} as const;

// Keep existing tool IDs so stored bot configurations need no migration.
export const builtInBotTools = {
  ...builtInBotPlugins.tasks.read,
  ...builtInBotPlugins.tasks.write,
  ...builtInBotPlugins.chat.read,
  ...builtInBotPlugins.chat.write,
} as const;
