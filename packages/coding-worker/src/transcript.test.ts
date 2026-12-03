import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSessionEntries } from "@earendil-works/pi-coding-agent";
import { transcriptPage } from "./transcript.ts";

test("paginates all visible transcript text without exposing internal records", () => {
  const long = "x".repeat(15999) + "🛰️" + "y".repeat(300_000);
  const input = [
    { type: "message", id: "1", message: { role: "user", content: "Hello" } },
    {
      type: "message",
      id: "2",
      message: {
        role: "assistant",
        content: [
          { type: "thinking", thinking: "Private internal trace" },
          { type: "toolCall", name: "read", arguments: { path: "README.md" } },
        ],
      },
    },
    {
      type: "message",
      id: "3",
      message: {
        role: "toolResult",
        toolName: "read",
        isError: false,
        content: [{ type: "text", text: long }],
      },
    },
    {
      type: "message",
      id: "4",
      message: { role: "assistant", content: [{ type: "text", text: "Done" }] },
    },
  ];
  const entries = parseSessionEntries(
    input.map((item) => JSON.stringify(item)).join("\n"),
  ).filter((entry) => entry.type !== "session");
  const first = transcriptPage(entries, 0);
  assert.notEqual(first.next, null);
  const second = transcriptPage(entries, first.next!);
  assert.equal(second.next, null);
  const visible = [...first.entries, ...second.entries];
  assert.equal(visible[0]?.text, "Hello");
  assert.equal(visible[1]?.kind, "tool-call");
  assert.equal(
    visible
      .filter((entry) => entry.kind === "tool-result")
      .map(({ text }) => text)
      .join(""),
    long,
  );
  assert.equal(visible.at(-1)?.text, "Done");
  assert.ok(!JSON.stringify(visible).includes("Private internal trace"));
});
