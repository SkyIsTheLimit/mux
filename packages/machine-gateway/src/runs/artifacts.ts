import { isNativeRunData, maxRunArtifacts } from "@mux/protocol";
import type { CodingArtifact } from "@mux/protocol";

export type PublishedArtifacts = [string, [string, CodingArtifact][]][];

export function createRunArtifacts(initial?: PublishedArtifacts) {
  const byRun = new Map(initial?.map(([id, files]) => [id, new Map(files)]));
  return {
    snapshot: (): PublishedArtifacts =>
      [...byRun].map(([id, files]) => [id, [...files]]),
    ids: (runId: string) => [...(byRun.get(runId)?.keys() ?? [])],
    read: (runId: string, id: string) => byRun.get(runId)?.get(id),
    publish(runId: string, input: CodingArtifact, active: boolean) {
      if (isNativeRunData(Buffer.from(input.base64, "base64")))
        return { kind: "native" } as const;
      if (!active) return { kind: "unavailable" } as const;
      const files = byRun.get(runId) ?? new Map<string, CodingArtifact>();
      if (files.size >= maxRunArtifacts)
        return { kind: "unavailable" } as const;
      const id = crypto.randomUUID();
      files.set(id, input);
      byRun.set(runId, files);
      return { kind: "published", id } as const;
    },
  };
}
