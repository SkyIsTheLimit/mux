import { open } from "node:fs/promises";

const pageBytes = 32_000;

export async function readRawSessionPage(path: string, offset: number) {
  const file = await open(path, "r");
  try {
    const { size } = await file.stat();
    if (offset >= size) return { text: "", next: null };

    // The opaque byte cursor lets later pages seek directly into the session.
    const page = Buffer.alloc(Math.min(pageBytes + 3, size - offset));
    let length = 0;
    while (length < page.length) {
      const { bytesRead } = await file.read(
        page,
        length,
        page.length - length,
        offset + length,
      );
      if (!bytesRead) break;
      length += bytesRead;
    }
    let end = Math.min(length, pageBytes);
    // Keep the final UTF-8 code point together in this page.
    while (end < length && (page[end] & 0xc0) === 0x80) end++;
    return {
      text: page.toString("utf8", 0, end),
      next: end > 0 && offset + end < size ? offset + end : null,
    };
  } finally {
    await file.close();
  }
}
