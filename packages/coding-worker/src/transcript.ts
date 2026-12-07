import type { SessionManager } from "@earendil-works/pi-coding-agent";
import type { RunTranscriptEntry, RunTranscriptPage } from "@mux/protocol";

type Entry = ReturnType<SessionManager["getEntries"]>[number];

export function rawSessionPage(source: string, offset: number) {
  let end = Math.min(source.length, offset + 32_000);
  if (
    /[\uD800-\uDBFF]/.test(source.charAt(end - 1)) &&
    /[\uDC00-\uDFFF]/.test(source.charAt(end))
  ) {
    end++;
  }
  return {
    text: source.slice(offset, end),
    next: end < source.length ? end : null,
  };
}

function readableText(
  value: string | readonly { type: string; text?: string }[],
) {
  if (typeof value === "string") return value;
  return value
    .flatMap((part) => {
      if (part.type === "text") return part.text ?? [];
      if (part.type === "image") return "[Image attachment]";
      return [];
    })
    .join("\n");
}

function* messages(entries: readonly Entry[]): Generator<RunTranscriptEntry> {
  for (const entry of entries) {
    if (entry.type !== "message") continue;
    const message = entry.message;
    if (message.role === "user") {
      yield { id: entry.id, kind: "user", text: readableText(message.content) };
    } else if (message.role === "assistant") {
      for (const [index, part] of message.content.entries()) {
        const id = entry.id + ":" + index;
        if (part.type === "text" && part.text)
          yield { id, kind: "assistant", text: part.text };
        if (part.type === "toolCall")
          yield {
            id,
            kind: "tool-call",
            tool: part.name,
            text: JSON.stringify(part.arguments, null, 2),
          };
      }
    } else if (message.role === "toolResult") {
      yield {
        id: entry.id,
        kind: "tool-result",
        tool: message.toolName,
        text: readableText(message.content),
        error: message.isError,
      };
    }
  }
}

export function transcriptPage(
  entries: readonly Entry[],
  offset: number,
): RunTranscriptPage {
  const page: RunTranscriptEntry[] = [];
  let size = 0;
  let count = 0;
  for (const message of messages(entries)) {
    // Split unusually long outputs rather than dropping text or exceeding the paired socket frame.
    for (let start = 0; start < Math.max(message.text.length, 1);) {
      const end = start + 16_000;
      const splitSurrogate =
        /[\uD800-\uDBFF]/.test(message.text.charAt(end - 1)) &&
        /[\uDC00-\uDFFF]/.test(message.text.charAt(end));
      const chunk = {
        ...message,
        id: message.id + "/" + start,
        text: message.text.slice(start, splitSurrogate ? end + 1 : end),
      };
      start = splitSurrogate ? end + 1 : end;
      if (count++ < offset) continue;
      const length = Buffer.byteLength(JSON.stringify(chunk));
      if (page.length && (size + length > 256_000 || page.length === 60))
        return { entries: page, next: offset + page.length };
      page.push(chunk);
      size += length;
    }
  }
  return { entries: page, next: null };
}
