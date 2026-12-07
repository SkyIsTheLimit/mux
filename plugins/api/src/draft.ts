import { lstat, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pluginDefinition } from "./api.ts";
import { readPlugin } from "./files.ts";
import { compilePluginToolSchema } from "./tool-schema.ts";

export async function createPluginDraft(
  root: string, input: unknown, skills: Readonly<Record<string, string>> = {},
) {
  const manifest = pluginDefinition.parse(input);
  for (const tool of Object.values(manifest.tools)) compilePluginToolSchema(tool.inputSchema);
  const expected = Object.keys(manifest.skills ?? {});
  if (Object.keys(skills).length !== expected.length ||
      expected.some((name) => !Object.hasOwn(skills, name) || !skills[name].trim() || Buffer.byteLength(skills[name]) > 65_536)) {
    throw new Error("Provide one nonempty Markdown file under 64 KB for every declared skill.");
  }
  const json = JSON.stringify(manifest, null, 2) + "\n";
  if (Buffer.byteLength(json) > 128 * 1024) throw new Error("The manifest exceeds 128 KB.");
  const drafts = join(root, ".drafts");
  const folder = join(drafts, manifest.id);
  await mkdir(drafts, { recursive: true });
  if (!(await lstat(drafts)).isDirectory()) throw new Error("The drafts location must be a directory, not a link.");
  await mkdir(folder);
  if (expected.length) {
    const directory = join(folder, "skills");
    await mkdir(directory);
    for (const name of expected) {
      await writeFile(join(directory, `${name}.md`), skills[name], { flag: "wx" });
    }
  }
  await writeFile(join(folder, "plugin.json"), json, { flag: "wx" });
  await readPlugin(folder);
  return { id: manifest.id, folder };
}
