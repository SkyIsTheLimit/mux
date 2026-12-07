import { createHash, randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import type { Plugin } from "./api.ts";
import { readPluginFile } from "./files.ts";

const botIdentity = z.uuid();

function grantPath(root: string, botId: string, pluginId: string, tool: string) {
  return join(root, ".grants", botIdentity.parse(botId), pluginId, `${tool}.grant`);
}

export function pluginToolRevision(plugin: Plugin, tool: string) {
  const definition = Object.hasOwn(plugin.tools, tool) ? plugin.tools[tool] : undefined;
  if (!plugin.mcp || !definition) return undefined;
  return createHash("sha256").update(JSON.stringify([plugin.mcp, definition])).digest("hex");
}

export async function hasPluginToolGrant(root: string, botId: string, plugin: Plugin, tool: string) {
  const revision = pluginToolRevision(plugin, tool);
  if (!revision) return false;
  try {
    return await readPluginFile(grantPath(root, botId, plugin.id, tool), 64) === revision;
  } catch {
    return false;
  }
}

export async function writePluginToolGrant(root: string, botId: string, plugin: Plugin, tool: string, access: "read" | "write") {
  const revision = pluginToolRevision(plugin, tool);
  if (!revision) throw new Error("Unknown plugin tool.");
  if (plugin.tools[tool].access !== access) throw new Error(`This tool requires explicit ${plugin.tools[tool].access} access.`);
  const path = grantPath(root, botId, plugin.id, tool);
  await mkdir(dirname(path), { recursive: true });
  const temporary = join(dirname(path), `.${randomUUID()}`);
  await writeFile(temporary, revision, { flag: "wx" });
  await rename(temporary, path);
}

export async function revokePluginToolGrant(root: string, botId: string, plugin: Plugin, tool: string) {
  if (!pluginToolRevision(plugin, tool)) throw new Error("Unknown plugin tool.");
  await rm(grantPath(root, botId, plugin.id, tool), { force: true });
}
