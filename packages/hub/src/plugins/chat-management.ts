import { chatsInternalPlugin } from "@mux/chats/internal-plugin";
import { z } from "zod";
import type { InternalPlugin } from "./contract.ts";

const text = z.string().trim().min(1).max(8000);

export const chatManagementPlugin = {
  ...chatsInternalPlugin,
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
} as const satisfies InternalPlugin;
