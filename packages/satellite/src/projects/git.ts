import { execFile } from "node:child_process";
import { isAbsolute } from "node:path";
import { promisify } from "node:util";
import type { GitCommand } from "@mux/protocol";

const run = promisify(execFile);

function argumentsFor(command: GitCommand) {
  switch (command.action) {
    case "status":
      return ["status", "--short", "--branch"];
    case "diff":
      return ["diff", "--no-ext-diff"];
    case "log":
      return ["log", "-20", "--oneline"];
    case "worktrees":
      return ["worktree", "list", "--porcelain"];
    case "addWorktree":
      return ["worktree", "add", "--", command.path, command.branch];
    case "removeWorktree":
      return ["worktree", "remove", "--", command.path];
    case "commit":
      return ["commit", "-m", command.message];
    case "fetch":
      return ["fetch"];
    case "pull":
      return ["pull", "--ff-only"];
    case "push":
      return ["push"];
  }
}

export async function runGit(worktree: string, command: GitCommand) {
  if ("path" in command && !isAbsolute(command.path))
    throw new Error("Choose an absolute worktree path.");
  const result = await run("git", ["-C", worktree, ...argumentsFor(command)], {
    encoding: "utf8",
    timeout: 60000,
    maxBuffer: 256 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
  return { output: result.stdout.trim() || result.stderr.trim() };
}
