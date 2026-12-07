import { createHash } from "node:crypto";
import type { ToolBinding } from "@mux/bot-runtime/process-client";
import { hasPluginToolGrant, pluginToolRevision } from "@mux/plugins/grants";
import { compilePluginToolSchema } from "@mux/plugins/tool-schema";
import type { InstalledPlugin } from "@mux/plugins/files";
import { getPlugins, pluginFolder } from "./installed.ts";
import { callMcpTool } from "./mcp.ts";

export async function bindMcpTools(
  plugins: readonly InstalledPlugin[],
  botId: string,
  signal: AbortSignal,
  guard: (operation: () => Promise<unknown>) => Promise<unknown>,
): Promise<ToolBinding[]> {
  const root = pluginFolder();
  const tools: ToolBinding[] = [];
  for (const plugin of plugins) {
    const endpoint = plugin.mcp?.url;
    if (!endpoint) continue;
    for (const [name, tool] of Object.entries(plugin.tools)) {
      if (!(await hasPluginToolGrant(root, botId, plugin, name))) continue;
      const revision = pluginToolRevision(plugin, name);
      const validate = compilePluginToolSchema(tool.inputSchema);
      const id = "plugin_" + createHash("sha256").update(`${plugin.id}/${name}`).digest("hex").slice(0, 24);
      tools.push({
        group: `plugin:${plugin.id}`,
        id,
        description: `[${plugin.name} / ${tool.access}] ${name}: ${tool.description}`,
        schema: tool.inputSchema as ToolBinding["schema"],
        async execute(input) {
          if (!input || typeof input !== "object" || Array.isArray(input) || !validate(input)) {
            return { error: "Invalid plugin tool arguments." };
          }
          return guard(async () => {
            signal.throwIfAborted();
            const current = (await getPlugins()).find((item): item is InstalledPlugin => "specVersion" in item && item.id === plugin.id);
            if (!current || pluginToolRevision(current, name) !== revision || !(await hasPluginToolGrant(root, botId, current, name))) {
              return { error: "The plugin tool is no longer granted." };
            }
            try {
              return await callMcpTool(endpoint, name, input as Record<string, unknown>, signal);
            } catch {
              return { error: "The plugin server could not complete the tool call." };
            }
          });
        },
      });
    }
  }
  return tools;
}
