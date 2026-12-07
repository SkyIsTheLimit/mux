import type { Command } from "commander";
import { mkdir, rename, rmdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pluginId, pluginJsonSchema } from "@mux/plugins/api";
import { revokePluginToolGrant, writePluginToolGrant } from "@mux/plugins/grants";
import { readPlugin } from "@mux/plugins/files";
import { stateRoot } from "./state.ts";

const root = join(stateRoot, "plugins");
const drafts = join(root, ".drafts");

async function reloadPlugins() {
  await mkdir(root, { recursive: true });
  const temporary = join(root, `.reload-${crypto.randomUUID()}`);
  await writeFile(temporary, crypto.randomUUID(), { flag: "wx" });
  await rename(temporary, join(root, ".reload"));
}

export function registerPluginCommands(program: Command) {
  const plugin = program.command("plugin").description("Manage local plugins");
  plugin.command("schema").description("Print the current plugin JSON Schema").action(() => {
    console.log(JSON.stringify(pluginJsonSchema(), null, 2));
  });
  plugin.command("init <id>").description("Scaffold an inactive plugin draft").action(async (value: string) => {
    const id = pluginId.parse(value);
    if (id === "mux-core") throw new Error("This ID is reserved for the Core plugin.");
    const folder = join(drafts, id);
    await mkdir(drafts, { recursive: true });
    await mkdir(folder);
    await writeFile(join(folder, "plugin.json"), JSON.stringify({ specVersion: 1, id, name: id, tools: {} }, null, 2) + "\n", { flag: "wx" });
    console.log(folder);
  });
  plugin.command("validate <folder>").option("--json", "Print machine-readable diagnostics")
    .description("Validate a local plugin without connecting to MCP")
    .action(async (folder: string, { json }: { json?: boolean }) => {
      try {
        const manifest = await readPlugin(resolve(folder));
        console.log(json ? JSON.stringify({ valid: true, id: manifest.id }) : `Valid plugin: ${manifest.id}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Invalid plugin.";
        if (!json) throw error;
        console.log(JSON.stringify({ valid: false, diagnostics: message.split("\n") }));
        process.exitCode = 1;
      }
    });
  plugin.command("enable <id>").description("Install a validated draft").action(async (value: string) => {
    const id = pluginId.parse(value);
    const from = join(drafts, id);
    const to = join(root, id);
    const manifest = await readPlugin(from);
    if (manifest.id !== id) throw new Error("Draft folder must match the manifest ID.");
    await mkdir(to);
    try {
      await rename(from, to);
    } catch (error) {
      await rmdir(to).catch(() => {});
      throw error;
    }
    await reloadPlugins();
    console.log(`Enabled ${id}. No tools have been granted.`);
  });
  plugin.command("grant <id> <tool>")
    .requiredOption("--bot <id>", "Bot ID")
    .requiredOption("--access <read|write>", "Explicit tool access")
    .description("Grant one installed tool to one bot")
    .action(async (value: string, tool: string, { bot, access }: { bot: string; access: string }) => {
      if (access !== "read" && access !== "write") throw new Error("Access must be read or write.");
      const id = pluginId.parse(value);
      const manifest = await readPlugin(join(root, id));
      if (manifest.id !== id) throw new Error("Folder name must match the manifest ID.");
      await writePluginToolGrant(root, bot, manifest, tool, access);
      console.log(`Granted ${access} access to ${id}/${tool} for ${bot}.`);
    });
  plugin.command("revoke <id> <tool>")
    .requiredOption("--bot <id>", "Bot ID")
    .description("Remove one tool grant")
    .action(async (value: string, tool: string, { bot }: { bot: string }) => {
      const id = pluginId.parse(value);
      const manifest = await readPlugin(join(root, id));
      if (manifest.id !== id) throw new Error("Folder name must match the manifest ID.");
      await revokePluginToolGrant(root, bot, manifest, tool);
      console.log(`Revoked ${id}/${tool} for ${bot}.`);
    });
  plugin.command("reload").description("Reload installed plugins before the next bot run").action(async () => {
    await reloadPlugins();
    console.log("The Hub will reload plugins before the next run.");
  });
}
