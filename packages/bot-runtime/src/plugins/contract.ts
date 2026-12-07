import type { ZodType } from "zod";

type ToolDefinition = readonly [description: string, inputSchema: ZodType];

export type BotPlugin = {
  readonly id: string;
  readonly name: string;
  readonly read: Readonly<Record<string, ToolDefinition>>;
  readonly write: Readonly<Record<string, ToolDefinition>>;
};
