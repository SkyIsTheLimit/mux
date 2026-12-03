import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import type { GitCheckout } from "@mux/protocol";
import { readGitWorktrees } from "./worktrees.ts";

function gitOutput(path: string, ...args: string[]) {
  return execFileSync("git", ["-C", path, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    timeout: 3000,
  });
}

export function remoteLocator(value: string) {
  const scp = /^(?:[^@/\s]+@)?([^:/\s]+):(.+)$/.exec(value);
  if (scp && !value.includes("://"))
    return (
      scp[1].toLowerCase() +
      "/" +
      scp[2]
        .replace(/^\//, "")
        .replace(/\.git\/?$/, "")
        .replace(/\/$/, "")
    );
  try {
    const url = new URL(value);
    if (!url.hostname) return url.pathname;
    return (
      url.host.toLowerCase() +
      url.pathname.replace(/\.git\/?$/, "").replace(/\/$/, "")
    );
  } catch {
    return value;
  }
}

function configuredRemotes(
  commonDir: string,
): NonNullable<GitCheckout["namedRemotes"]> {
  const remotes = new Map<
    string,
    NonNullable<GitCheckout["namedRemotes"]>[number]["urls"]
  >();
  let config: string;
  try {
    config = gitOutput(
      commonDir,
      "config",
      "--file",
      join(commonDir, "config"),
      "--includes",
      "--null",
      "--get-regexp",
      "^remote\\..*\\.[^.]+$",
    );
  } catch (error) {
    if ((error as { status?: number }).status === 1) config = "";
    else throw error;
  }
  for (const record of config.split("\0")) {
    const separator = record.indexOf("\n");
    const key = separator === -1 ? record : record.slice(0, separator);
    const nameAndKind = /^remote\.(.+)\.([^.]+)$/.exec(key);
    if (!nameAndKind) continue;
    const [, name, kind] = nameAndKind;
    const urls = remotes.get(name) ?? [];
    remotes.set(name, urls);
    if (separator === -1 || (kind !== "pushurl" && kind !== "url")) continue;
    // The snapshot crosses a process and persistence boundary; strip HTTP URL userinfo.
    const url = record
      .slice(separator + 1)
      .replace(/^(https?:\/\/)[^/?#]*@/i, "$1");
    urls.push({
      kind,
      ordinal: urls.filter((entry) => entry.kind === kind).length,
      url,
    });
  }
  return [...remotes]
    .map(([name, urls]) => ({ name, urls }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function discoverCheckout(path: string): GitCheckout | undefined {
  try {
    const commonDir = realpathSync(
      gitOutput(
        path,
        "rev-parse",
        "--path-format=absolute",
        "--git-common-dir",
      ).replace(/\r?\n$/, ""),
    );
    const bare =
      gitOutput(path, "rev-parse", "--is-bare-repository").trim() === "true";
    const containingPath = bare
      ? undefined
      : realpathSync(
          gitOutput(path, "rev-parse", "--show-toplevel").replace(/\r?\n$/, ""),
        );
    const worktrees = readGitWorktrees(path);
    const namedRemotes = configuredRemotes(commonDir);
    const remotes = namedRemotes.flatMap(({ name, urls }) =>
      urls.flatMap(({ kind, url }) =>
        kind === "url" && url ? [{ name, locator: remoteLocator(url) }] : [],
      ),
    );
    return {
      commonDir,
      mainPath: worktrees.find(({ isMain }) => isMain)?.rootPath ?? commonDir,
      remotes,
      containingPath,
      worktrees,
      namedRemotes,
    };
  } catch {
    return undefined;
  }
}
