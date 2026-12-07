import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readRawSessionPage } from "./raw-session.ts";

test("raw file pages use byte offsets and preserve records, newlines, and split UTF-8 characters", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "mux-raw-session-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "session.jsonl");
  const prefix = '{"type":"session"}\r\n' + "é";
  const source =
    prefix + "x".repeat(31_999 - Buffer.byteLength(prefix)) + "🛰" +
    '\n{"type":"custom","payload":"<test>"}\n\n';
  await writeFile(path, source);
  const first = await readRawSessionPage(path, 0);
  assert.equal(first.next, 32_003);
  assert.ok(first.text.endsWith("🛰"));
  const second = await readRawSessionPage(path, first.next);
  assert.equal(second.next, null);
  assert.equal(first.text + second.text, source);
  assert.deepEqual(await readRawSessionPage(path, Buffer.byteLength(source)), {
    text: "",
    next: null,
  });
});
