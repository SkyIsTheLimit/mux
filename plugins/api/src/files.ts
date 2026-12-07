import { constants } from "node:fs";
import { lstat, open, readdir } from "node:fs/promises";
import { join } from "node:path";
import { pluginDefinition, pluginId } from "./api.ts";
import { compilePluginToolSchema } from "./tool-schema.ts";
import type { Plugin } from "./api.ts";

export type PluginSkill = { id: string; name: string; description: string; source: "shared"; instructions: string };
export type InstalledPlugin = Plugin & { readonly skillFiles: readonly PluginSkill[] };

export async function readPluginFile(filename: string, limit: number) {
  const file = await open(filename, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > limit) throw new Error("Expected a regular file under the size limit.");
    const buffer = Buffer.alloc(limit + 1);
    let size = 0;
    while (size < buffer.length) {
      const { bytesRead } = await file.read(buffer, size, buffer.length - size, size);
      if (!bytesRead) break;
      size += bytesRead;
    }
    if (size > limit) throw new Error("File exceeds its size limit.");
    return buffer.toString("utf8", 0, size);
  } finally {
    await file.close();
  }
}

export async function readPlugin(folder: string): Promise<InstalledPlugin> {
  if (!(await lstat(folder)).isDirectory()) throw new Error("Expected a plugin directory, not a link.");
  let input: unknown;
  try {
    input = JSON.parse(await readPluginFile(join(folder, "plugin.json"), 128 * 1024));
  } catch {
    throw new Error("plugin.json must be readable JSON under 128 KB.");
  }
  const parsed = pluginDefinition.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues.map(({ path, message }) => `${path.join(".") || "manifest"}: ${message}`).join("\n"));
  }
  const manifest = parsed.data;
  for (const [name, tool] of Object.entries(manifest.tools)) {
    try {
      compilePluginToolSchema(tool.inputSchema);
    } catch {
      throw new Error(`tools.${name}.inputSchema: Expected a valid Draft 7 JSON Schema without external references.`);
    }
  }
  const skillsPath = join(folder, "skills");
  if (Object.keys(manifest.skills ?? {}).length && !(await lstat(skillsPath)).isDirectory()) {
    throw new Error("Expected a skills directory, not a link.");
  }
  const skillFiles = await Promise.all(Object.entries(manifest.skills ?? {}).map(async ([name, description]) => {
    const instructions = (await readPluginFile(join(skillsPath, `${name}.md`), 65_536)).trim();
    if (!instructions) throw new Error(`Skill ${name} is empty.`);
    return { id: `plugin:${manifest.id}/${name}`, name, description, source: "shared" as const, instructions };
  }));
  return { ...manifest, skillFiles };
}

export async function loadPlugins(root: string, onInvalid: (id: string, error: unknown) => void) {
  const entries = await readdir(root, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const plugins: InstalledPlugin[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory() || !pluginId.safeParse(entry.name).success) continue;
    try {
      const plugin = await readPlugin(join(root, entry.name));
      if (plugin.id !== entry.name) throw new Error("Folder name must match the manifest ID.");
      plugins.push(plugin);
    } catch (error) {
      onInvalid(entry.name, error);
    }
  }
  return plugins;
}
