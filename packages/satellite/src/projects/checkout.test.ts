import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { discoverCheckout, remoteLocator } from "./checkout.ts";
import { discoverWorktrees } from "./worktrees.ts";
import { createProjects } from "./service.ts";
import { gitCheckout } from "@mux/protocol";

test("Satellite registers a subfolder with its containing worktree and ordered remote URLs", async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "mux-checkout-")));
  const repo = join(root, "repo");
  const branch = join(root, "branch");
  const git = (...args: string[]) =>
    execFileSync("git", args, { stdio: "ignore" });
  try {
    git("init", repo);
    git(
      "-C",
      repo,
      "-c",
      "user.email=fixture@mux.invalid",
      "-c",
      "user.name=Fixture",
      "commit",
      "--allow-empty",
      "-m",
      "Fixture",
    );
    git(
      "-C",
      repo,
      "remote",
      "add",
      "origin",
      "https://fake:credential@example.com/team/app.git",
    );
    git(
      "-C",
      repo,
      "remote",
      "add",
      "upstream",
      "git@example.com:other/app.git",
    );
    git("-C", repo, "worktree", "add", "-b", "feature", branch);
    const subfolder = join(branch, "nested");
    mkdirSync(subfolder);
    git(
      "-C",
      repo,
      "config",
      "--add",
      "remote.origin.url",
      "git@example.com:team/mirror.git",
    );
    git(
      "-C",
      repo,
      "config",
      "--add",
      "remote.origin.pushurl",
      "git@example.com:team/push.git",
    );
    git(
      "-C",
      repo,
      "config",
      "--add",
      "remote.origin.pushurl",
      "git@example.com:team/push-mirror.git",
    );
    git(
      "-C",
      repo,
      "config",
      "remote.docs.fetch",
      "+refs/heads/*:refs/remotes/docs/*",
    );
    git(
      "-C",
      repo,
      "config",
      "url.ssh://rewritten.invalid/.insteadOf",
      "git@example.com:",
    );
    git("-C", repo, "config", "extensions.worktreeConfig", "true");
    git(
      "-C",
      branch,
      "config",
      "--worktree",
      "--add",
      "remote.origin.url",
      "https://worktree.invalid/git",
    );
    git(
      "-C",
      branch,
      "config",
      "--worktree",
      "remote.private.url",
      "https://worktree.invalid/other",
    );
    git(
      "config",
      "--file",
      join(repo, ".git", "mux.fixture-include"),
      "remote.included.url",
      "https://example.invalid/included.git",
    );
    git("-C", repo, "config", "--add", "include.path", "mux.fixture-include");
    const snapshot = await createProjects(repo, discoverWorktrees).register(
      subfolder,
    );
    assert.equal(snapshot.rootPath, subfolder);
    assert.deepEqual(snapshot.worktreePaths, [subfolder, repo, branch]);

    const checkout = gitCheckout.parse(snapshot.checkout);
    assert.equal(checkout.commonDir, join(repo, ".git"));
    assert.equal(checkout.mainPath, repo);
    assert.equal(checkout.containingPath, branch);
    assert.deepEqual(checkout.worktrees, [
      { rootPath: repo, isMain: true },
      { rootPath: branch, isMain: false },
    ]);
    assert.deepEqual(checkout.namedRemotes, [
      { name: "docs", urls: [] },
      {
        name: "included",
        urls: [
          {
            kind: "url",
            ordinal: 0,
            url: "https://example.invalid/included.git",
          },
        ],
      },
      {
        name: "origin",
        urls: [
          { kind: "url", ordinal: 0, url: "https://example.com/team/app.git" },
          { kind: "url", ordinal: 1, url: "git@example.com:team/mirror.git" },
          { kind: "pushurl", ordinal: 0, url: "git@example.com:team/push.git" },
          {
            kind: "pushurl",
            ordinal: 1,
            url: "git@example.com:team/push-mirror.git",
          },
        ],
      },
      {
        name: "upstream",
        urls: [
          { kind: "url", ordinal: 0, url: "git@example.com:other/app.git" },
        ],
      },
    ]);
    assert.deepEqual(
      checkout.namedRemotes,
      discoverCheckout(repo)?.namedRemotes,
    );
    assert.deepEqual(checkout.remotes, [
      { name: "included", locator: "example.invalid/included" },
      { name: "origin", locator: "example.com/team/app" },
      { name: "origin", locator: "example.com/team/mirror" },
      { name: "upstream", locator: "example.com/other/app" },
    ]);
    const bare = join(root, "bare.git");
    git("init", "--bare", bare);
    const bareCheckout = discoverCheckout(bare);
    assert.equal(bareCheckout?.commonDir, bare);
    assert.equal(bareCheckout?.containingPath, undefined);
    assert.deepEqual(bareCheckout?.worktrees, []);
    assert.equal(
      remoteLocator("git@example.com:team/app.git"),
      "example.com/team/app",
    );
    assert.equal(discoverCheckout(root), undefined);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
