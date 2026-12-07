import { readFile, readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { botDirectory } from "./bot-files.ts";

const muxSkills = ["manage-tasks", "delegate-coding-work", "report-coding-run"];
const builtinId = (name: string) => `builtin:mux/${name}`;

type SkillSource = "builtin" | "shared" | "bot";
type Skill = {
  id: string;
  name: string;
  description: string;
  source: SkillSource;
  instructions: string;
};

async function readSkill(
  filename: string | URL,
  id: string,
  name: string,
  source: SkillSource,
): Promise<Skill> {
  const markdown = await readFile(filename, "utf8");
  if (Buffer.byteLength(markdown) > 65_536)
    throw new Error(`Skill ${id} is larger than 64 KB.`);
  const frontMatter = /^---\s*\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n/.exec(
    markdown,
  );
  const description =
    /^description:[ \t]*(.+)$/m.exec(frontMatter?.[1] ?? "")?.[1]?.trim() ?? "";
  const instructions = markdown.slice(frontMatter?.[0].length ?? 0).trim();
  if (!instructions) throw new Error(`Skill ${id} has no instructions.`);
  return { id, name, description, source, instructions };
}

function sharedSkillsDirectory() {
  const hub = process.env.MUX_HUB_STATE;
  return join(
    hub ? dirname(hub) : (process.env.MUX_STATE_DIR ?? join(homedir(), ".mux")),
    "skills",
  );
}

async function readUserSkills(root: string, source: "shared" | "bot") {
  const entries = await readdir(root, { withFileTypes: true }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    },
  );
  const skills = await Promise.all(
    entries
      .filter(
        (entry) =>
          entry.isDirectory() && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.name),
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(async ({ name }) => {
        try {
          return await readSkill(
            join(root, name, "SKILL.md"),
            `${source}:${name}`,
            name,
            source,
          );
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT")
            console.warn(`Could not load ${source} skill ${name}:`, error);
        }
      }),
  );
  return skills.filter((skill) => skill !== undefined);
}

async function discoverSkills(botId: string, presetKey: string | null) {
  const [builtin, shared, privateSkills] = await Promise.all([
    Promise.all(
      (presetKey === "mux" ? muxSkills : []).map((name) =>
        readSkill(
          new URL(`../built-in-skills/mux/${name}/SKILL.md`, import.meta.url),
          builtinId(name),
          name,
          "builtin",
        ),
      ),
    ),
    readUserSkills(sharedSkillsDirectory(), "shared"),
    readUserSkills(join(botDirectory(botId), "skills"), "bot"),
  ]);
  return [...builtin, ...shared, ...privateSkills];
}

export async function listBotSkills(
  botId: string,
  presetKey: string | null,
  skillIds: readonly string[],
  extraSkills: readonly Skill[] = [],
) {
  return [...(await discoverSkills(botId, presetKey)), ...extraSkills].map(
    ({ id, name, description, source }) => ({
      id,
      name,
      description,
      source,
      enabled: source === "builtin" || skillIds.includes(id),
    }),
  );
}

export async function loadBotSkills(
  botId: string,
  presetKey: string | null,
  skillIds: readonly string[],
  extraSkills: readonly Skill[] = [],
) {
  const enabled = [...(await discoverSkills(botId, presetKey)), ...extraSkills].filter(
    ({ id, source }) => source === "builtin" || skillIds.includes(id),
  );
  const byId = new Map(enabled.map((skill) => [skill.id, skill.instructions]));
  return {
    catalog: enabled.map(({ id, description }) => ({ id, description })),
    read: (id: string) => byId.get(id),
  };
}

export type BotSkillSnapshot = Awaited<ReturnType<typeof loadBotSkills>>;
