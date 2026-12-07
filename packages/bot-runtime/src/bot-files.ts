import { link, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export const muxInstructions =
  "You are Mux, a concise project orchestrator. Answer conversational questions directly, and use tools to manage work when asked.";

export function botDirectory(botId: string) {
  if (!/^[a-z0-9_-]+$/i.test(botId)) throw new Error("Invalid bot ID.");
  return join(
    process.env.MUX_HUB_STATE ||
      join(process.env.MUX_STATE_DIR || join(homedir(), ".mux"), "hub"),
    "bots",
    botId,
  );
}

async function writeInstructions(botId: string, text: string, seed = false) {
  const directory = botDirectory(botId);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const filename = join(directory, "INSTRUCTIONS.md");
  const pending = join(directory, ".instructions-" + crypto.randomUUID());
  try {
    await writeFile(pending, text, { flag: "wx", mode: 0o600 });
    if (seed) {
      await link(pending, filename).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      });
    } else {
      await rename(pending, filename);
    }
  } finally {
    await rm(pending, { force: true });
  }
}

export async function readBotInstructions(botId: string, initial = muxInstructions) {
  const filename = join(botDirectory(botId), "INSTRUCTIONS.md");
  try {
    return await readFile(filename, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    await writeInstructions(botId, initial, true);
    return readFile(filename, "utf8");
  }
}

export function saveBotInstructions(botId: string, text: string) {
  return writeInstructions(botId, text);
}
