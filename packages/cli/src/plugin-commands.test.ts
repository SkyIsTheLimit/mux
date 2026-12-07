import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

test("the CLI scaffolds, validates, and explicitly enables a draft", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mux-plugin-cli-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL("./index.ts", import.meta.url));
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, "plugin", ...args], {
    env: { ...process.env, MUX_STATE_DIR: root },
    encoding: "utf8",
  });
  const folder = join(root, "plugins", ".drafts", "calendar");
  assert.equal(run("init", "calendar").status, 0);
  const result = run("validate", folder, "--json");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { valid: true, id: "calendar" });
  assert.equal(run("init", "calendar").status, 1);
  assert.equal(run("enable", "calendar").status, 0);
  assert.ok(await readFile(join(root, "plugins", ".reload"), "utf8"));
  assert.equal(run("validate", folder, "--json").status, 1);
  assert.equal(run("validate", join(root, "plugins", "calendar")).status, 0);
});
