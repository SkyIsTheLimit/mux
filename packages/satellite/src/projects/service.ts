import { basename } from "node:path";
import { hostname } from "node:os";
import type { GitCommand } from "@mux/protocol";
import { runGit } from "./git.ts";
import { discoverCheckout } from "./checkout.ts";
import type { discoverWorktrees } from "./worktrees.ts";
import { createFolder, listFolders, resolveDirectory } from "./folders.ts";

export function createProjects(
  folder: string,
  discover: typeof discoverWorktrees,
) {
  const registered = new Map<string, string[]>();
  let scannedAt = 0;
  let paths: string[] = [];
  let checkout: ReturnType<typeof discoverCheckout>;

  function worktrees() {
    if (Date.now() - scannedAt > 2000) {
      paths = discover(folder);
      checkout = discoverCheckout(folder);
      scannedAt = Date.now();
    }
    return paths;
  }

  async function register(path: string) {
    const rootPath = await resolveDirectory(path);
    await listFolders(rootPath);
    const worktreePaths = discover(rootPath);
    registered.set(rootPath, worktreePaths);
    return {
      name: hostname(),
      project: basename(rootPath) || rootPath,
      rootPath,
      worktreePaths,
      checkout: discoverCheckout(rootPath) ?? null,
    };
  }

  function includesWorktree(path: string) {
    return (
      worktrees().includes(path) ||
      [...registered.values()].some((paths) => paths.includes(path))
    );
  }

  return {
    initial: () => ({
      name: hostname(),
      project: basename(folder),
      rootPath: folder,
      worktreePaths: worktrees(),
      checkout: checkout ?? null,
    }),
    listFolders,
    createFolder,
    register,
    includesWorktree,
    async git(path: string, command: GitCommand) {
      if (!includesWorktree(path)) return;
      const result = await runGit(path, command);
      if (
        command.action === "addWorktree" ||
        command.action === "removeWorktree"
      ) {
        scannedAt = 0;
        await register(path);
      }
      return result;
    },
  };
}
