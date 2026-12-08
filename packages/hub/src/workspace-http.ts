import { Hono } from "hono";
import { workspaceAction } from "@mux/protocol";
import { createWorkspaceResolver } from "./workspace-auth.server.ts";
import { loadInitialMachine, relayToMachine } from "./machine.server.ts";
import { changeWorkspace } from "./workspace-selection.server.ts";

export function createWorkspaceHttp(
  resolveWorkspace: ReturnType<typeof createWorkspaceResolver>,
) {
  return new Hono()
    .get("/internal/workspace", async (c) => {
      const access = await resolveWorkspace(c.req.raw);
      c.header("Cache-Control", "no-store");
      if (access.status !== 200) return c.json(access, access.status);
      return c.json({
        workspaceKey: access.account.workspaceId,
        workspaces: access.workspaces,
        snapshot: await loadInitialMachine(access.account),
      });
    })
    .post("/internal/workspace", async (c) => {
      const access = await resolveWorkspace(c.req.raw);
      if (access.status !== 200)
        return c.json(
          { error: "Sign in to manage workspaces." },
          access.status,
        );
      const input = workspaceAction.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!input.success)
        return c.json({ error: "Invalid workspace selection." }, 400);
      const result = await changeWorkspace(access, input.data);
      return result
        ? c.json(result)
        : c.json({ error: "This workspace does not exist." }, 404);
    })
    .on(["GET", "POST", "PATCH", "DELETE"], "/api/workspace/*", async (c) => {
      const access = await resolveWorkspace(c.req.raw);
      if (access.status !== 200)
        return c.json({ error: "Sign in to access Mux." }, access.status);
      const expected = c.req.header("X-Mux-Workspace");
      if (expected && expected !== access.account.workspaceId)
        return c.json({ error: "Reload to open the selected workspace." }, 409);
      return relayToMachine(c.req.raw, access.account);
    });
}
