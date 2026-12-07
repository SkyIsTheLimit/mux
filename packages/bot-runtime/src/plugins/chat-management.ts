import { z } from "zod";
import type { BotPlugin } from "./contract.ts";

const text = z.string().trim().min(1).max(8000);

export const chatManagementPlugin = {
  id: "chat-management",
  name: "Chat Management",
  read: {
    searchChat: [
      "Fuzzy-search prior messages in this chat.",
      z.object({ query: text.max(200) }),
    ],
  },
  write: {
    sendMessage: [
      "Send a message to the current chat immediately.",
      z.object({ message: text }),
    ],
  },
} as const satisfies BotPlugin;
