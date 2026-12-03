import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { muxInstructions, readBotInstructions, saveBotInstructions } from "./bot-files.ts";

test("each bot keeps editable instructions in its own folder", async (t) => {
  const state = await mkdtemp(join(tmpdir(), "mux-bot-instructions-"));
  const previous = process.env.MUX_HUB_STATE;
  process.env.MUX_HUB_STATE = state;
  t.after(async () => {
    if (previous === undefined) delete process.env.MUX_HUB_STATE;
    else process.env.MUX_HUB_STATE = previous;
    await rm(state, { recursive: true, force: true });
  });

  assert.deepEqual(await Promise.all([
    readBotInstructions("bot-a"),
    readBotInstructions("bot-a"),
  ]), [muxInstructions, muxInstructions]);
  await saveBotInstructions("bot-a", "# Work quietly\n");
  assert.equal(await readBotInstructions("bot-a"), "# Work quietly\n");
  assert.equal(
    await readFile(join(state, "bots", "bot-a", "INSTRUCTIONS.md"), "utf8"),
    "# Work quietly\n",
  );
  assert.equal(await readBotInstructions("bot-b"), muxInstructions);
  await saveBotInstructions("bot-a", "");
  assert.equal(await readBotInstructions("bot-a"), "");
  await assert.rejects(readBotInstructions("../outside"), /Invalid bot ID/);
});
