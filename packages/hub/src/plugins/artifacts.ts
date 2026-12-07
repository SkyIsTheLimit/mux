import { z } from "zod";
import type { InternalPlugin } from "./contract.ts";

const id = z.uuid();
const artifact = z.object({
  filename: z.string().trim().min(1).max(180),
  text: z.string().min(1).max(32000),
});

export const artifactsPlugin = {
  id: "artifacts",
  name: "Artifacts",
  read: {
    getArtifact: [
      "Read a workspace artifact and its text if available.",
      z.object({ artifactId: id }),
    ],
  },
  write: {
    createArtifact: ["Publish a new text file artifact.", artifact],
    updateArtifact: [
      "Replace an existing text artifact with new contents.",
      artifact.extend({ artifactId: id }),
    ],
    deleteArtifact: [
      "Delete a workspace artifact when the user asks.",
      z.object({ artifactId: id }),
    ],
  },
} as const satisfies InternalPlugin;
