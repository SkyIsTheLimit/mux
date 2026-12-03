import assert from "node:assert/strict";
import { test } from "node:test";
import { muxIdle, muxPanelMotion, muxReaction } from "./reaction.ts";

test("opening the panel wakes one eye first and settles into a smile", () => {
  assert.equal(muxReaction("awake", 0).expression, "asleep");
  assert.equal(muxReaction("awake", 200).expression, "peek");
  assert.equal(muxReaction("awake", 360).expression, "alert");
  assert.ok(muxReaction("awake", 360).roll > 0);
  assert.equal(muxReaction("awake", 800).expression, "smile");
  assert.equal(muxReaction("awake", 800).roll, 0);
  assert.equal(muxReaction("awake", 800).hologram, 0);
});

test("work nods first, turns the palm, then unfolds the hologram", () => {
  const nod = muxReaction("working", 145);
  assert.ok(nod.pitch > 0);
  assert.equal(nod.hologram, 0);

  const unfolding = muxReaction("working", 360);
  assert.equal(unfolding.pitch, 0);
  assert.equal(unfolding.palm, 0);
  assert.ok(unfolding.hologram > 0 && unfolding.hologram < 1);

  assert.equal(muxReaction("working", Infinity).hologram, 1);
  assert.equal(muxReaction("idle", Infinity).hologram, 0);
});

test("idle keeps eyes open except for brief blinks and glances in both directions", () => {
  assert.deepEqual(muxIdle(0), { expression: "smile", yaw: 0 });
  assert.equal(muxIdle(3300).expression, "asleep");
  assert.equal(muxIdle(3415).expression, "smile");
  assert.equal(muxIdle(8000).expression, "asleep");
  assert.ok(muxIdle(1950).yaw > 0);
  assert.ok(muxIdle(5850).yaw < 0);
});

test("the panel glances both ways and waves once after its scheduled delay", () => {
  const waveAt = 3100;
  assert.equal(muxPanelMotion(3000, waveAt).arm, 0);
  assert.ok(muxPanelMotion(3450, waveAt).arm > 1);
  assert.ok(Math.abs(muxPanelMotion(3500, waveAt).wrist) > 0.1);
  assert.equal(muxPanelMotion(4400, waveAt).arm, 0);
  assert.equal(Math.abs(muxPanelMotion(6000, waveAt).wrist), 0);
  assert.ok(muxPanelMotion(2800, waveAt).yaw > 0);
  assert.ok(muxPanelMotion(6600, waveAt).yaw < 0);
});
