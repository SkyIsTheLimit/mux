import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { workerRoutes } from "./routes.ts";

test("creates and lists a persistent custom worker without modifying shared workers", async (t) => {
  const state = await mkdtemp(join(tmpdir(), "mux-custom-worker-"));
  t.after(() => rm(state, { recursive: true, force: true }));
  const app = workerRoutes(state);
  const send = (payload: object) =>
    app.request("/workers/custom", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  const id = crypto.randomUUID();
  const worker = { id, name: "Research Helper", description: "Collect notes" };
  const instructions = "Summarize findings.";
  assert.equal(
    (await send({ ...worker, id: "../shared", instructions })).status,
    400,
  );
  assert.equal((await send({ ...worker, instructions })).status, 201);
  assert.equal((await send({ ...worker, instructions })).status, 201);
  assert.equal(
    (await send({ ...worker, instructions: "Different" })).status,
    409,
  );
  assert.equal(
    await readFile(join(state, "workers", "custom", id, "AGENTS.md"), "utf8"),
    instructions,
  );
  assert.deepEqual(
    await (await workerRoutes(state).request("/workers/custom")).json(),
    [worker],
  );
});
