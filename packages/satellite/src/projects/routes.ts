import { Hono } from "hono";
import { gitCommand, localFolderPath } from "@mux/protocol";
import type { Run } from "@mux/protocol";
import type { createProjects } from "./service.ts";

export function projectRoutes(
  projects: ReturnType<typeof createProjects>,
  readRuns: () => Run[],
) {
  return new Hono()
    .get("/", (c) => c.json({ ...projects.initial(), runs: readRuns() }))
    .get("/folders", async (c) => {
      try {
        const query = c.req.query("path");
        return c.json(
          await projects.listFolders(
            query === undefined ? undefined : localFolderPath.parse(query),
          ),
        );
      } catch {
        return c.json(
          { error: "Mux couldn’t read that folder. Choose another folder." },
          422,
        );
      }
    })
    .post("/git", async (c) => {
      const body = await c.req.json().catch(() => null);
      const path = localFolderPath.safeParse(body?.path);
      const command = gitCommand.safeParse(body?.command);
      if (!path.success || !command.success)
        return c.json({ error: "Choose a Git operation and worktree." }, 400);
      try {
        const result = await projects.git(path.data, command.data);
        return result
          ? c.json(result)
          : c.json(
              { error: "That worktree is not registered on this Satellite." },
              404,
            );
      } catch {
        return c.json(
          { error: "Git could not complete the operation in this worktree." },
          422,
        );
      }
    })
    .post("/projects", async (c) => {
      const input = localFolderPath.safeParse(
        (await c.req.json().catch(() => null))?.path,
      );
      if (!input.success) return c.json({ error: "Choose a folder." }, 400);
      try {
        return c.json({
          ...(await projects.register(input.data)),
          runs: readRuns(),
        });
      } catch {
        return c.json(
          { error: "Mux couldn’t open that folder. Choose another folder." },
          422,
        );
      }
    });
}
