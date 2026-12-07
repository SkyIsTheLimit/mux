import { z } from "zod";
import type { ZodType } from "zod";

type ToolDefinition = readonly [description: string, inputSchema: ZodType];

export type InternalToolGroup = {
  readonly read: Readonly<Record<string, ToolDefinition>>;
  readonly write: Readonly<Record<string, ToolDefinition>>;
};

export type InternalPlugin = InternalToolGroup & {
  readonly id: string;
  readonly name: string;
};

const toolName = z.string().min(1);

export const pluginDefinition = z
  .strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    mcp: z.strictObject({
      url: z.url({ protocol: /^https?$/ }),
    }),
    tools: z.strictObject({
      read: z.array(toolName),
      write: z.array(toolName),
    }),
  })
  .refine(
    ({ tools }) => {
      const names = [...tools.read, ...tools.write];
      return new Set(names).size === names.length;
    },
    { message: "Classify each tool exactly once.", path: ["tools"] },
  );

export type Plugin = z.infer<typeof pluginDefinition>;
