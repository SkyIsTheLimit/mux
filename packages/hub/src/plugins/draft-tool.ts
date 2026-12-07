import type { ToolBinding } from "@mux/bot-runtime/process-client";
import { createPluginDraft } from "@mux/plugins/draft";
import { z } from "zod";
import { pluginFolder } from "./installed.ts";

const inputSchema = z.strictObject({
  manifestJson: z.string().min(1).max(131_072),
  skills: z.record(z.string(), z.string().max(65_536)).optional(),
});

export function draftPluginBinding(
  guard: (operation: () => Promise<unknown>) => Promise<unknown>,
): ToolBinding {
  return {
    group: "plugins",
    id: "draftPlugin",
    description: "Draft an inactive plugin when the user asks to make one. manifestJson is a JSON string with specVersion: 1, a lowercase kebab-case id, name, and a tools object keyed by tool name. Each tool has access (read or write), description, and inputSchema (JSON Schema object). With tools, provide mcp.url. Optional skills maps skill names to descriptions; supply their Markdown in the skills argument. Drafts do not connect to MCP, overwrite an existing draft, enable a plugin, or grant any tools.",
    schema: z.toJSONSchema(inputSchema, { target: "draft-07", io: "input" }) as ToolBinding["schema"],
    async execute(input) {
      const parsed = inputSchema.safeParse(input);
      if (!parsed.success) return { error: "Invalid plugin draft arguments." };
      return guard(async () => {
        try {
          const manifest: unknown = JSON.parse(parsed.data.manifestJson);
          const draft = await createPluginDraft(pluginFolder(), manifest, parsed.data.skills);
          return { id: draft.id, enabled: false, nextStep: `Review the draft, then run mux plugin enable ${draft.id} on the Hub machine.` };
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "EEXIST") return { error: "A draft with this ID already exists." };
          if (error instanceof SyntaxError) return { error: "The manifest must be valid JSON." };
          if (error instanceof z.ZodError) return { error: error.issues.map(({ path, message }) => `${path.join(".")}: ${message}`).join("\n") };
          if ((error as NodeJS.ErrnoException).code) return { error: "Could not save the plugin draft." };
          return { error: error instanceof Error ? error.message : "Could not draft the plugin." };
        }
      });
    },
  };
}
