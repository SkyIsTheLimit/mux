import { z } from "zod";

const transcriptFields = { id: z.string(), text: z.string() };
export const runTranscriptEntry = z.discriminatedUnion("kind", [
  z.object({ ...transcriptFields, kind: z.literal("user") }),
  z.object({ ...transcriptFields, kind: z.literal("assistant") }),
  z.object({
    ...transcriptFields,
    kind: z.literal("tool-call"),
    tool: z.string(),
  }),
  z.object({
    ...transcriptFields,
    kind: z.literal("tool-result"),
    tool: z.string(),
    error: z.boolean(),
  }),
]);
export const runTranscriptOffset = z.coerce
  .number()
  .int()
  .min(0)
  .max(Number.MAX_SAFE_INTEGER);
export const runTranscriptPage = z.object({
  entries: z.array(runTranscriptEntry),
  next: runTranscriptOffset.nullable(),
});
export const runSessionFormat = z.enum(["transcript", "raw"]);
export type RunSessionFormat = z.infer<typeof runSessionFormat>;
export const rawRunSessionPage = z.object({
  text: z.string(),
  next: runTranscriptOffset.nullable(),
});
export type RunTranscriptEntry = z.infer<typeof runTranscriptEntry>;
export type RunTranscriptPage = z.infer<typeof runTranscriptPage>;
