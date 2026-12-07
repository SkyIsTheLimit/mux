import type { PublicSchema } from "@mastra/core/schema";
import type { MuxTurn } from "./index.ts";

export type ToolSpec = {
  id: string;
  group: string;
  description: string;
  schema: Extract<PublicSchema, { type?: unknown }>;
};

export type ToolBinding = ToolSpec & { execute: (input: unknown) => Promise<unknown> };

type ModelConfiguration = {
  botId: string;
  model: string;
  instructions: string;
  reasoning: string | null;
};

export type RuntimeRequest =
  | {
      type: "run";
      id: string;
      configuration: ModelConfiguration;
      turn: Omit<MuxTurn, "signal" | "toolsets" | "skills" | "toolBindings">;
      tools: ToolSpec[];
      skills: { id: string; description: string; text: string | undefined }[];
    }
  | { type: "steer"; id: string; runId: string; threadId: string; message: string; attachments?: MuxTurn["attachments"] }
  | { type: "abort"; id: string }
  | { type: "toolResult"; id: string; result: unknown };

export type RuntimeResponse =
  | { type: "runResult"; id: string; message: string }
  | { type: "steerResult"; id: string; delivered: boolean }
  | { type: "error"; id: string; message: string }
  | { type: "tool"; id: string; callId: string; toolId: string; input: unknown };
