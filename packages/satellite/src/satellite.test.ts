import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Control, RunRequest } from "@mux/protocol";
import { createSatelliteApp } from "./index.ts";

const createApp = (options: Parameters<typeof createSatelliteApp>[0]) =>
  createSatelliteApp(options).app;

test("runs Pi in the assigned registered worktree and forwards controls", async () => {
  const headers = { "Content-Type": "application/json" };
  const sent: Control[] = [];
  const directories: string[] = [];
  const app = createApp({
    folder: "/tmp/example",
    discover: () => ["/tmp/example", "/tmp/feature"],
    start: ({ folder }) => {
      directories.push(folder);
      return (command) => {
        sent.push(command);
      };
    },
  });
  const post = (body: object) => ({
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  for (const path of ["/", "/folders?path=/tmp"]) {
    const get = await app.request(path);
    const head = await app.request(path, { method: "HEAD" });
    assert.equal(get.status, 200);
    assert.equal(head.status, get.status);
    assert.equal(
      head.headers.get("Content-Type"),
      get.headers.get("Content-Type"),
    );
    assert.equal(await head.text(), "");
  }
  assert.equal(
    (await app.request("/runs", { method: "POST", body: "{}" })).status,
    415,
  );
  assert.equal((await app.request("/runs", post({}))).status, 400);
  const request: RunRequest = {
    id: crypto.randomUUID(),
    taskId: crypto.randomUUID(),
    prompt: "Read README",
    localPath: "/tmp/feature",
  };
  assert.equal(
    (
      await app.request(
        "/runs",
        post({ ...request, localPath: "/tmp/not-registered" }),
      )
    ).status,
    409,
  );
  assert.equal((await app.request("/runs", post(request))).status, 201);
  assert.equal((await app.request("/runs", post(request))).status, 200);
  const publish = (file: object) =>
    app.request(`/runs/${request.id}/artifacts`, post(file));
  const sessionLog = JSON.stringify({
    type: "session",
    id: request.id,
    version: 3,
    cwd: "/tmp/worktree",
  });
  assert.equal(
    (
      await publish({
        filename: "renamed.txt",
        base64: btoa(sessionLog + "\n{}"),
      })
    ).status,
    400,
  );
  const file = { filename: "report.md", base64: btoa("hello") };
  assert.equal((await publish({ ...file, filename: "../bad" })).status, 400);
  assert.equal(
    (await publish({ ...file, base64: "A".repeat(352000) })).status,
    413,
  );
  for (let i = 0; i < 4; i++) {
    const response = await publish(file);
    assert.equal(response.status, 201);
    const { id } = await response.json();
    assert.deepEqual(
      await (await app.request(`/runs/${request.id}/artifacts/${id}`)).json(),
      file,
    );
  }
  assert.equal((await publish(file)).status, 409);
  const snapshot = await (await app.request("/")).json();
  assert.equal(snapshot.runs[0].artifactIds.length, 4);
  assert.equal(new Set(snapshot.runs[0].artifactIds).size, 4);
  assert.deepEqual(directories, ["/tmp/feature"]);
  assert.equal(
    (await app.request(`/runs/${request.id}/control`, post({ action: "stop" })))
      .status,
    204,
  );
  assert.deepEqual(sent, [{ action: "stop" }]);
});

test("browses directories without returning files and adds an existing folder", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "mux-folders-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const project = join(home, "New Project");
  const file = join(home, "notes.txt");
  await mkdir(project);
  await mkdir(join(home, ".hidden"));
  await writeFile(file, "not a folder");
  const app = createApp({
    folder: home,
    discover: (path) => [path],
    start: ({ folder }) => {
      assert.equal(folder, realpathSync(project));
      return () => {};
    },
  });
  const listing = await app.request(
    "/folders?" + new URLSearchParams({ path: home }),
  );
  assert.equal(listing.status, 200);
  assert.deepEqual((await listing.json()).folders, [
    { name: "New Project", path: realpathSync(project) },
  ]);
  const post = (body: object) => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const create = (name: string, path = home) =>
    app.request("/folders", post({ path, name }));
  for (const name of ["", " ", ".", "..", ".hidden-child", "../escape", "a/b", "a\\b", "/tmp", "nul", "bad\0name"]) {
    assert.equal((await create(name)).status, 400, name);
  }
  assert.equal((await create("notes.txt")).status, 409);
  assert.equal((await create("child", file)).status, 422);
  assert.equal((await create("child", join(home, "missing"))).status, 422);
  assert.equal((await create("child", "relative")).status, 422);
  const created = await create("Release notes");
  assert.equal(created.status, 201);
  const child = join(realpathSync(home), "Release notes");
  assert.deepEqual(await created.json(), { name: "Release notes", path: child });
  assert.equal((await create("Release notes")).status, 409);
  const input = {
    id: crypto.randomUUID(),
    taskId: crypto.randomUUID(),
    prompt: "Read README",
    localPath: realpathSync(project),
  };
  assert.equal(
    (await app.request("/runs", post({ ...input, localPath: child }))).status,
    409,
  );
  assert.equal((await app.request("/runs", post(input))).status, 409);
  assert.equal(
    (await app.request("/projects", post({ path: file }))).status,
    422,
  );
  assert.equal(
    (await app.request("/projects", post({ path: project }))).status,
    200,
  );
  assert.equal((await app.request("/runs", post(input))).status, 201);
});

test("reloads Satellite run state and keeps published artifacts on interruption", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "mux-run-state-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const stateFile = join(directory, "runs.sqlite");
  const options = {
    folder: directory,
    stateFile,
    discover: () => [directory],
    start: () => () => {},
  };
  const app = createApp(options);
  const post = (body: object) => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const id = crypto.randomUUID();
  const response = await app.request(
    "/runs",
    post({
      id,
      taskId: crypto.randomUUID(),
      prompt: "Read README",
      localPath: directory,
    }),
  );
  assert.equal(response.status, 201);
  const file = { filename: "report.md", base64: btoa("# Report") };
  const publish = await app.request(`/runs/${id}/artifacts`, post(file));
  assert.equal(publish.status, 201);
  const artifactId = (await publish.json()).id;

  const restored = createApp(options);
  const snapshot = await (await restored.request("/")).json();
  assert.equal(snapshot.runs[0].status, "interrupted");
  assert.deepEqual(snapshot.runs[0].artifactIds, [artifactId]);
  const artifact = await restored.request(
    `/runs/${id}/artifacts/${artifactId}`,
  );
  assert.deepEqual(await artifact.json(), file);
});

test("Satellite runs four jobs in the same worktree, deduplicates requests and restores its waiting queue", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "mux-waiting-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const stateFile = join(directory, "runs.sqlite");
  const started: string[] = [];
  const finish = new Map<string, () => void>();
  const options: Parameters<typeof createApp>[0] = {
    folder: directory,
    stateFile,
    discover: () => [directory],
    capacity: 4,
    start: ({ run, onFinish }) => {
      started.push(run.id);
      finish.set(run.id, () => {
        run.status = "completed";
        onFinish?.(run);
      });
      return () => {};
    },
  };
  const app = createApp(options);
  const requests = Array.from({ length: 6 }, () => ({
    id: crypto.randomUUID(),
    prompt: "Test a runner",
    taskId: crypto.randomUUID(),
    localPath: directory,
  }));
  const post = (gateway: typeof app, input: RunRequest) =>
    gateway.request("/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  for (const request of requests)
    assert.equal((await post(app, request)).status, 201);
  assert.deepEqual(
    started,
    requests.slice(0, 4).map(({ id }) => id),
  );
  const waiting = await post(app, requests[4]);
  assert.equal(waiting.status, 200);
  assert.equal((await waiting.json()).status, "queued");
  finish.get(requests[0].id)?.();
  await Promise.resolve();
  assert.equal(started.at(-1), requests[4].id);

  const recovered: string[] = [];
  const afterRestart = createApp({
    ...options,
    start: ({ run }) => {
      recovered.push(run.id);
      return () => {};
    },
  });
  await Promise.resolve();
  assert.deepEqual(recovered, [requests[5].id]);
  assert.equal((await post(afterRestart, requests[5])).status, 200);
  assert.equal(recovered.length, 1);
});

test("Satellite Git management runs scoped operations and syncs with a local remote", async (t) => {
  const { execFileSync } = await import("node:child_process");
  const root = await mkdtemp(join(tmpdir(), "mux-git-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const folder = join(root, "checkout");
  const remote = join(root, "remote.git");
  const git = (...args: string[]) =>
    execFileSync("git", args, { stdio: "ignore" });
  git("init", "--bare", remote);
  git("init", "-b", "main", folder);
  git("-C", folder, "config", "user.email", "mux-fixture@example.test");
  git("-C", folder, "config", "user.name", "Mux Fixture");
  git("-C", folder, "config", "push.default", "current");
  git("-C", folder, "remote", "add", "origin", remote);
  await writeFile(join(folder, "notes.md"), "# Fixture");
  git("-C", folder, "add", "notes.md");
  const path = realpathSync(folder);
  const app = createApp({ folder: path });
  const command = (action: string, fields: object = {}, worktree = path) =>
    app.request("/git", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: worktree, command: { action, ...fields } }),
    });
  assert.equal(
    (await command("commit", { message: "Save fixture notes" })).status,
    200,
  );
  assert.equal((await command("push")).status, 200);
  assert.equal((await command("fetch")).status, 200);
  const chosen = join(root, "review");
  assert.equal(
    (await command("addWorktree", { path: chosen, branch: "main" })).status,
    422,
  );
  git("-C", folder, "branch", "review");
  assert.equal(
    (await command("addWorktree", { path: chosen, branch: "review" })).status,
    200,
  );
  assert.match((await (await command("worktrees")).json()).output, /review/);
  assert.equal((await command("removeWorktree", { path: chosen })).status, 200);
  assert.equal((await command("status", {}, root)).status, 404);
});
