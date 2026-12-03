import { execFileSync } from "node:child_process";
import { realpathSync, statSync } from "node:fs";

export function readGitWorktrees(folder: string) {
  const output = execFileSync(
    "git",
    ["-C", folder, "worktree", "list", "--porcelain", "-z"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000 },
  );
  return output.split("\0\0").flatMap((record, index) => {
    const [first, ...fields] = record.split("\0");
    if (!first?.startsWith("worktree ") || fields.includes("bare")) return [];
    const root = first.slice("worktree ".length);
    try {
      const rootPath = realpathSync(root);
      return statSync(rootPath).isDirectory()
        ? [{ rootPath, isMain: index === 0 }]
        : [];
    } catch {
      return [];
    }
  });
}

export function discoverWorktrees(folder: string): string[] {
  try {
    return [
      ...new Set([
        folder,
        ...readGitWorktrees(folder).map(({ rootPath }) => rootPath),
      ]),
    ];
  } catch {
    return [folder];
  }
}
