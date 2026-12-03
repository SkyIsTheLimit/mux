import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { customWorker } from "@mux/protocol";
import type { NewCustomWorker } from "@mux/protocol";

export function createWorkerStore(directory: string) {
  const root = join(directory, "workers", "custom");

  async function entries() {
    return readdir(root, { withFileTypes: true }).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return [];
        throw error;
      },
    );
  }

  async function read(id: string) {
    return customWorker.parse(
      JSON.parse(await readFile(join(root, id, "worker.json"), "utf8")),
    );
  }

  return {
    async list() {
      return Promise.all(
        (await entries())
          .filter(
            (entry) =>
              entry.isDirectory() && /^[a-f0-9-]{36}$/i.test(entry.name),
          )
          .map((entry) => read(entry.name)),
      );
    },
    async create({ instructions, ...worker }: NewCustomWorker) {
      await mkdir(root, { recursive: true, mode: 0o700 });
      const pending = await mkdtemp(join(root, ".pending-"));
      try {
        await writeFile(
          join(pending, "worker.json"),
          JSON.stringify(worker, null, 2) + "\n",
          { mode: 0o600 },
        );
        await writeFile(join(pending, "AGENTS.md"), instructions, {
          mode: 0o600,
        });
        try {
          await rename(pending, join(root, worker.id));
        } catch (error) {
          if (
            !["EEXIST", "ENOTEMPTY"].includes(
              (error as NodeJS.ErrnoException).code ?? "",
            )
          )
            throw error;
          const previous = await read(worker.id);
          if (
            previous.name !== worker.name ||
            previous.description !== worker.description ||
            (await readFile(join(root, worker.id, "AGENTS.md"), "utf8")) !==
              instructions
          )
            return;
        }
        return worker;
      } finally {
        await rm(pending, { force: true, recursive: true });
      }
    },
  };
}
