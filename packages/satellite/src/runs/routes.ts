import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import {
  codingArtifact,
  control,
  localFolderPath,
  maxPromptRequestBytes,
  projectId,
  runRequest,
  runSessionFormat,
  runTranscriptOffset,
} from "@mux/protocol";
import { listCodingModels, readPiSession, readRawPiSession } from "@mux/coding-worker";
import type { createRuns } from "./service.ts";

export function runRoutes(runs: ReturnType<typeof createRuns>, model?: string) {
  return new Hono()
    .post("/:id/models", async (c) => {
      const id = projectId.safeParse(c.req.param("id"));
      const body = await c.req.json().catch(() => null);
      const path = localFolderPath.safeParse(body?.path);
      if (!id.success || !path.success || !runs.has(id.data)) return c.notFound();
      return c.json(await listCodingModels(path.data, id.data, model));
    })
    .post(
      "/",
      bodyLimit({ maxSize: maxPromptRequestBytes + 1024 }),
      async (c) => {
        const input = runRequest.safeParse(
          await c.req.json().catch(() => null),
        );
        if (!input.success)
          return c.json({ error: "Invalid coding run request." }, 400);
        const result = runs.create(input.data);
        switch (result.kind) {
          case "existing":
            return c.json(result.run);
          case "not-continuable":
            return c.json(
              {
                error:
                  "This completed session is no longer available on this Satellite.",
              },
              409,
            );
          case "busy":
            return c.json({ error: "A run is already active." }, 409);
          case "unregistered":
            return c.json(
              { error: "That worktree is not registered on this machine." },
              409,
            );
          case "started":
            return c.json(result.run, 201);
        }
      },
    )
    .post("/:id/session", async (c) => {
      const id = projectId.safeParse(c.req.param("id"));
      const body = await c.req.json().catch(() => null);
      const path = localFolderPath.safeParse(body?.path);
      const offset = runTranscriptOffset.safeParse(body?.offset);
      const format = runSessionFormat.safeParse(body?.format ?? "transcript");
      if (
        !id.success ||
        !path.success ||
        !offset.success ||
        !format.success ||
        !runs.has(id.data)
      )
        return c.notFound();
      const readSession = format.data === "raw" ? readRawPiSession : readPiSession;
      const page = await readSession(path.data, id.data, offset.data);
      return page ? c.json(page) : c.notFound();
    })
    .post("/:id/artifacts", bodyLimit({ maxSize: 352000 }), async (c) => {
      const input = codingArtifact.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!input.success)
        return c.json(
          {
            error:
              "Send a filename and up to 256 KiB of base64-encoded file contents.",
          },
          400,
        );
      const result = runs.publish(c.req.param("id"), input.data);
      switch (result.kind) {
        case "native":
          return c.json(
            { error: "Native session logs stay on the machine." },
            400,
          );
        case "unavailable":
          return c.json(
            {
              error:
                "Only active runs with fewer than four artifacts can publish.",
            },
            409,
          );
        case "published":
          return c.json({ id: result.id }, 201);
      }
    })
    .get("/:id/artifacts/:artifactId", (c) => {
      const file = runs.artifact(c.req.param("id"), c.req.param("artifactId"));
      return file ? c.json(file) : c.notFound();
    })
    .post(
      "/:id/control",
      bodyLimit({ maxSize: maxPromptRequestBytes }),
      async (c) => {
        const input = control.safeParse(await c.req.json().catch(() => null));
        if (!input.success)
          return c.json({ error: "Invalid run control." }, 400);
        if (!runs.control(c.req.param("id"), input.data)) {
          return c.json({ error: "This run is no longer active." }, 409);
        }
        return c.body(null, 204);
      },
    );
}
