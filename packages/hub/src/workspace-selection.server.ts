import type { workspaceAction } from "@mux/protocol";
import { centralDispatch } from "./central-dispatch.server.ts";
import { getHubDatabase } from "./db/local.server.ts";
import { workspaceRows } from "./db/workspace.server.ts";
import { readHubSettings } from "./hub-config.server.ts";
import type { createWorkspaceResolver } from "./workspace-auth.server.ts";

type Access = Extract<
  Awaited<ReturnType<ReturnType<typeof createWorkspaceResolver>>>,
  { status: 200 }
>;

export async function changeWorkspace(
  access: Access,
  data: (typeof workspaceAction)["_output"],
) {
  let id: string;
  if (data.action === "switch") {
    if (!access.workspaces.some((workspace) => workspace.id === data.id))
      return;
    id = data.id;
  } else {
    const db = await getHubDatabase();
    const workspace = workspaceRows(
      db,
      access.account.humanId,
      data.name,
      data.description,
    );
    await db.batch(workspace.statements);
    await centralDispatch.emit("chats.all.create", {
      chatId: workspace.chatId,
      workspaceId: workspace.workspaceId,
    });
    id = workspace.workspaceId;
  }
  const settings = await readHubSettings();
  return { id, secure: settings?.origin.startsWith("https://") ?? false };
}
