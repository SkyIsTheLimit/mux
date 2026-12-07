import { z } from "zod";
import type { ZodType } from "zod";

type ToolDefinition = readonly [description: string, inputSchema: ZodType];

export type InternalPlugin = {
  readonly id: string;
  readonly name: string;
  readonly read: Readonly<Record<string, ToolDefinition>>;
  readonly skillIds?: readonly string[];
  readonly write: Readonly<Record<string, ToolDefinition>>;
};

export const pluginId = z.string().max(64).regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
const toolName = z.string().max(64).regex(/^[A-Za-z][A-Za-z0-9_-]*$/);
const description = z.string().trim().min(1).max(500);

const inputSchema = z.looseObject({ type: z.literal("object") });
const httpUrl = z.url({ protocol: /^https?$/ }).refine((value) => {
  try {
    const url = new URL(value);
    return !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}, "Use an HTTP(S) endpoint without credentials, a query, or a fragment.");

export const pluginDefinition = z.strictObject({
  specVersion: z.literal(1),
  id: pluginId,
  name: description,
  skills: z.record(pluginId, description).optional(),
  mcp: z.strictObject({ url: httpUrl }).optional(),
  tools: z.record(toolName, z.strictObject({
    access: z.enum(["read", "write"]),
    description,
    inputSchema,
  })),
}).superRefine((manifest, ctx) => {
  if (Object.keys(manifest.tools).length && !manifest.mcp) {
    ctx.addIssue({ code: "custom", path: ["mcp"], message: "Specify an MCP endpoint for declared tools." });
  }
  if (manifest.id === "mux-core") {
    ctx.addIssue({ code: "custom", path: ["id"], message: "This ID is reserved for the Core plugin." });
  }
});

export type Plugin = z.infer<typeof pluginDefinition>;

export function pluginJsonSchema() {
  return {
    ...z.toJSONSchema(pluginDefinition, { target: "draft-07" }),
    not: { properties: { id: { const: "mux-core" } }, required: ["id"] },
    if: { properties: { tools: { minProperties: 1 } }, required: ["tools"] },
    then: { required: ["mcp"] },
  };
}
