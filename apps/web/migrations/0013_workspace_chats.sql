DROP INDEX `chats_workspaceId_unique`;--> statement-breakpoint
CREATE INDEX `chats_workspace_time` ON `chats` (`workspaceId`,`created_at`);--> statement-breakpoint
ALTER TABLE `workspaces` ADD `workspace_chat_id` text REFERENCES chats(id);--> statement-breakpoint
ALTER TABLE `workspaces` ADD `mux_bot_actor_id` text REFERENCES bots(actor_id);
--> statement-breakpoint
UPDATE workspaces SET mux_bot_actor_id = (
  SELECT bot.actor_id FROM bots AS bot
  WHERE bot."workspaceId" = workspaces.id AND bot.preset_key = 'mux'
);
--> statement-breakpoint
UPDATE workspaces SET workspace_chat_id = (
  SELECT chats.id FROM chats
  WHERE chats."workspaceId" = workspaces.id
  ORDER BY chats.created_at, chats.id LIMIT 1
);
--> statement-breakpoint
INSERT OR IGNORE INTO chat_members (chat_id, actor_id)
SELECT workspace.workspace_chat_id, bot.actor_id
FROM workspaces AS workspace
JOIN bots AS bot ON bot."workspaceId" = workspace.id
WHERE workspace.workspace_chat_id IS NOT NULL;
--> statement-breakpoint
INSERT OR IGNORE INTO chat_members (chat_id, actor_id)
SELECT workspace.workspace_chat_id, owner."actorId"
FROM workspaces AS workspace
JOIN hubs AS hub ON hub.id = workspace.hub_id
JOIN users AS owner ON owner.id = hub."ownerUserId"
WHERE workspace.workspace_chat_id IS NOT NULL AND owner."actorId" IS NOT NULL;
--> statement-breakpoint
CREATE TEMP TABLE new_bot_chats AS
SELECT workspace.id AS workspace_id, owner."actorId" AS human_id, bot.actor_id AS bot_id,
  lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-8' || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) AS chat_id,
  original.created_at AS created_at
FROM workspaces AS workspace
JOIN chats AS original ON original.id = workspace.workspace_chat_id
JOIN hubs AS hub ON hub.id = workspace.hub_id
JOIN users AS owner ON owner.id = hub."ownerUserId"
JOIN bots AS bot ON bot."workspaceId" = workspace.id
WHERE owner."actorId" IS NOT NULL;
--> statement-breakpoint
INSERT INTO chats ("workspaceId", id, created_at)
SELECT workspace_id, chat_id, created_at FROM new_bot_chats;
--> statement-breakpoint
INSERT INTO chat_members (chat_id, actor_id)
SELECT chat_id, human_id FROM new_bot_chats
UNION ALL
SELECT chat_id, bot_id FROM new_bot_chats;
--> statement-breakpoint
DROP TABLE new_bot_chats;
