DROP TRIGGER `chat_members_actor_insert`;
--> statement-breakpoint
DROP TRIGGER `chat_members_actor_update`;
--> statement-breakpoint
DROP TRIGGER `bot_runs_references_insert`;
--> statement-breakpoint
DROP TRIGGER `bot_runs_references_update`;
--> statement-breakpoint
DROP TRIGGER `artifacts_references_insert`;
--> statement-breakpoint
DROP TRIGGER `artifacts_references_update`;
--> statement-breakpoint
CREATE TABLE `bots` (
	`workspaceId` text NOT NULL,
	`actor_id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`preset_key` text,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `actors`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "bot_preset_matches_source" CHECK(("bots"."source" = 'built_in' AND "bots"."preset_key" IS NOT NULL)
        OR ("bots"."source" = 'user' AND "bots"."preset_key" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bots_workspaceId_preset_key_unique` ON `bots` (`workspaceId`,`preset_key`);
--> statement-breakpoint
INSERT INTO bots (workspaceId, actor_id, source, preset_key) SELECT workspaceId, actor_id, 'built_in', 'mux' FROM bot_profiles;
--> statement-breakpoint
CREATE TABLE `bot_configurations` (
	`bot_actor_id` text NOT NULL,
	`version` integer NOT NULL,
	`model` text NOT NULL,
	`reasoning` text,
	`tool_ids` text NOT NULL,
	`skill_ids` text NOT NULL,
	PRIMARY KEY(`bot_actor_id`, `version`),
	FOREIGN KEY (`bot_actor_id`) REFERENCES `bots`(`actor_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO bot_configurations (bot_actor_id, version, model, reasoning, tool_ids, skill_ids)
SELECT actor_id, 1, model, NULL, '["createTask","getTask","updateTask","deleteTask","searchTasks","createArtifact","getArtifact","updateArtifact","deleteArtifact","getWorkspace","listProjects","getProject","sendMessage","searchChat","submitCodingRun","getCodingRuns","steerCodingRun","followUpCodingRun","abortCodingRun"]', '[]' FROM bot_profiles;
--> statement-breakpoint
CREATE TEMP TABLE mux_artifact_links AS SELECT id, project_task_id, bot_run_id, coding_run_id FROM artifacts;
--> statement-breakpoint
CREATE TEMP TABLE mux_message_attachments AS SELECT message_id, artifact_id FROM message_attachments;
--> statement-breakpoint
DROP TABLE message_attachments;
--> statement-breakpoint
CREATE TABLE `__new_artifacts` (
	`id` text PRIMARY KEY NOT NULL,
	`workspaceId` text NOT NULL,
	`object_key` text NOT NULL,
	`filename` text NOT NULL,
	`category` text NOT NULL,
	`media_type` text NOT NULL,
	`preview` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_artifacts`("id", "workspaceId", "object_key", "filename", "category", "media_type", "preview", "created_at") SELECT "id", "workspaceId", "object_key", "filename", "category", "media_type", "preview", "created_at" FROM `artifacts`;
--> statement-breakpoint
DROP TABLE artifacts;
--> statement-breakpoint
ALTER TABLE `__new_artifacts` RENAME TO `artifacts`;
--> statement-breakpoint
CREATE UNIQUE INDEX `artifacts_object_key_unique` ON `artifacts` (`object_key`);
--> statement-breakpoint
CREATE INDEX `artifacts_workspace_time` ON `artifacts` (`workspaceId`,`created_at`);
--> statement-breakpoint
CREATE TABLE `__new_bot_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`bot_actor_id` text NOT NULL,
	`configuration_version` integer NOT NULL,
	`trigger_kind` text NOT NULL,
	`trigger_message_id` text,
	`supersedes_run_id` text,
	`reply_message_id` text,
	`status` text NOT NULL,
	`started_at` integer NOT NULL,
	FOREIGN KEY (`trigger_message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`supersedes_run_id`) REFERENCES `__new_bot_runs`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`reply_message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`bot_actor_id`,`configuration_version`) REFERENCES `bot_configurations`(`bot_actor_id`,`version`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "bot_run_trigger" CHECK(("__new_bot_runs"."trigger_kind" = 'chat_message' AND "__new_bot_runs"."trigger_message_id" IS NOT NULL)
        OR ("__new_bot_runs"."trigger_kind" IN ('event', 'schedule', 'manual') AND "__new_bot_runs"."trigger_message_id" IS NULL))
);
--> statement-breakpoint
INSERT INTO __new_bot_runs
  (id, bot_actor_id, configuration_version, trigger_kind, trigger_message_id, supersedes_run_id, reply_message_id, status, started_at)
SELECT r.id, r.bot_actor_id, 1, 'chat_message', r.trigger_message_id, r.supersedes_run_id, r.reply_message_id, r.status, m.created_at
FROM bot_runs r JOIN messages m ON m.id = r.trigger_message_id;
--> statement-breakpoint
DROP TABLE bot_runs;
--> statement-breakpoint
ALTER TABLE `__new_bot_runs` RENAME TO `bot_runs`;
--> statement-breakpoint
DROP TABLE bot_profiles;
--> statement-breakpoint
CREATE TABLE `bot_run_artifacts` (
	`bot_run_id` text NOT NULL,
	`artifact_id` text NOT NULL,
	PRIMARY KEY(`bot_run_id`, `artifact_id`),
	FOREIGN KEY (`bot_run_id`) REFERENCES `bot_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`artifact_id`) REFERENCES `artifacts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bot_run_artifacts_artifact_id_unique` ON `bot_run_artifacts` (`artifact_id`);
--> statement-breakpoint
INSERT INTO bot_run_artifacts (bot_run_id, artifact_id) SELECT bot_run_id, id FROM mux_artifact_links WHERE bot_run_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE `coding_run_artifacts` (
	`coding_run_id` text NOT NULL,
	`artifact_id` text NOT NULL,
	PRIMARY KEY(`coding_run_id`, `artifact_id`),
	FOREIGN KEY (`coding_run_id`) REFERENCES `coding_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`artifact_id`) REFERENCES `artifacts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `coding_run_artifacts_artifact_id_unique` ON `coding_run_artifacts` (`artifact_id`);
--> statement-breakpoint
INSERT INTO coding_run_artifacts (coding_run_id, artifact_id) SELECT coding_run_id, id FROM mux_artifact_links WHERE coding_run_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE `project_task_artifacts` (
	`project_task_id` text NOT NULL,
	`artifact_id` text NOT NULL,
	PRIMARY KEY(`project_task_id`, `artifact_id`),
	FOREIGN KEY (`project_task_id`) REFERENCES `project_tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`artifact_id`) REFERENCES `artifacts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_task_artifacts_artifact_id_unique` ON `project_task_artifacts` (`artifact_id`);
--> statement-breakpoint
INSERT INTO project_task_artifacts (project_task_id, artifact_id) SELECT project_task_id, id FROM mux_artifact_links WHERE project_task_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE `message_attachments` (
	`message_id` text NOT NULL,
	`artifact_id` text NOT NULL,
	PRIMARY KEY(`message_id`, `artifact_id`),
	FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`artifact_id`) REFERENCES `artifacts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `message_attachments_artifact` ON `message_attachments` (`artifact_id`);
--> statement-breakpoint
INSERT INTO message_attachments (message_id, artifact_id) SELECT message_id, artifact_id FROM mux_message_attachments;
--> statement-breakpoint
DROP TABLE mux_message_attachments;
--> statement-breakpoint
DROP TABLE mux_artifact_links;
--> statement-breakpoint
CREATE TRIGGER chat_members_actor_insert
BEFORE INSERT ON chat_members
WHEN NOT EXISTS (SELECT 1 FROM hub_settings WHERE ownerActorId = NEW.actor_id) AND NOT EXISTS (SELECT 1 FROM bots b JOIN chats c ON c.workspaceId = b.workspaceId WHERE b.actor_id = NEW.actor_id AND c.id = NEW.chat_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid chat_members workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER chat_members_actor_update
BEFORE UPDATE OF chat_id, actor_id ON chat_members
WHEN NOT EXISTS (SELECT 1 FROM hub_settings WHERE ownerActorId = NEW.actor_id) AND NOT EXISTS (SELECT 1 FROM bots b JOIN chats c ON c.workspaceId = b.workspaceId WHERE b.actor_id = NEW.actor_id AND c.id = NEW.chat_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid chat_members workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER bot_runs_references_insert
BEFORE INSERT ON bot_runs
WHEN (NEW.trigger_message_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM messages m JOIN chats c ON c.id = m.chat_id JOIN bots b ON b.workspaceId = c.workspaceId WHERE m.id = NEW.trigger_message_id AND b.actor_id = NEW.bot_actor_id))
  OR (NEW.reply_message_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM messages r JOIN chats c ON c.id = r.chat_id JOIN bots b ON b.workspaceId = c.workspaceId
    WHERE r.id = NEW.reply_message_id AND b.actor_id = NEW.bot_actor_id
      AND (NEW.trigger_message_id IS NULL OR EXISTS (SELECT 1 FROM messages m WHERE m.id = NEW.trigger_message_id AND m.chat_id = r.chat_id))
  ))
  OR (NEW.supersedes_run_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM bot_runs p WHERE p.id = NEW.supersedes_run_id AND p.bot_actor_id = NEW.bot_actor_id
      AND (NEW.trigger_message_id IS NULL OR EXISTS (SELECT 1 FROM messages prev JOIN messages curr ON curr.chat_id = prev.chat_id WHERE prev.id = p.trigger_message_id AND curr.id = NEW.trigger_message_id))
  ))
BEGIN
  SELECT RAISE(ABORT, 'Invalid bot_runs workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER bot_runs_references_update
BEFORE UPDATE OF trigger_message_id, bot_actor_id, reply_message_id, supersedes_run_id ON bot_runs
WHEN (NEW.trigger_message_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM messages m JOIN chats c ON c.id = m.chat_id JOIN bots b ON b.workspaceId = c.workspaceId WHERE m.id = NEW.trigger_message_id AND b.actor_id = NEW.bot_actor_id))
  OR (NEW.reply_message_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM messages r JOIN chats c ON c.id = r.chat_id JOIN bots b ON b.workspaceId = c.workspaceId
    WHERE r.id = NEW.reply_message_id AND b.actor_id = NEW.bot_actor_id
      AND (NEW.trigger_message_id IS NULL OR EXISTS (SELECT 1 FROM messages m WHERE m.id = NEW.trigger_message_id AND m.chat_id = r.chat_id))
  ))
  OR (NEW.supersedes_run_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM bot_runs p WHERE p.id = NEW.supersedes_run_id AND p.bot_actor_id = NEW.bot_actor_id
      AND (NEW.trigger_message_id IS NULL OR EXISTS (SELECT 1 FROM messages prev JOIN messages curr ON curr.chat_id = prev.chat_id WHERE prev.id = p.trigger_message_id AND curr.id = NEW.trigger_message_id))
  ))
BEGIN
  SELECT RAISE(ABORT, 'Invalid bot_runs workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER bot_run_artifacts_references_insert
BEFORE INSERT ON bot_run_artifacts
WHEN NOT EXISTS (SELECT 1 FROM bot_runs r JOIN bots b ON b.actor_id = r.bot_actor_id JOIN artifacts a ON a.workspaceId = b.workspaceId WHERE r.id = NEW.bot_run_id AND a.id = NEW.artifact_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid bot_run_artifacts workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER bot_run_artifacts_references_update
BEFORE UPDATE OF bot_run_id, artifact_id ON bot_run_artifacts
WHEN NOT EXISTS (SELECT 1 FROM bot_runs r JOIN bots b ON b.actor_id = r.bot_actor_id JOIN artifacts a ON a.workspaceId = b.workspaceId WHERE r.id = NEW.bot_run_id AND a.id = NEW.artifact_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid bot_run_artifacts workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER coding_run_artifacts_references_insert
BEFORE INSERT ON coding_run_artifacts
WHEN NOT EXISTS (SELECT 1 FROM coding_runs r JOIN project_tasks p ON p.project_id = r.project_id AND p.task_id = r.task_id JOIN artifacts a ON a.workspaceId = p.workspaceId WHERE r.id = NEW.coding_run_id AND a.id = NEW.artifact_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid coding_run_artifacts workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER coding_run_artifacts_references_update
BEFORE UPDATE OF coding_run_id, artifact_id ON coding_run_artifacts
WHEN NOT EXISTS (SELECT 1 FROM coding_runs r JOIN project_tasks p ON p.project_id = r.project_id AND p.task_id = r.task_id JOIN artifacts a ON a.workspaceId = p.workspaceId WHERE r.id = NEW.coding_run_id AND a.id = NEW.artifact_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid coding_run_artifacts workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER project_task_artifacts_references_insert
BEFORE INSERT ON project_task_artifacts
WHEN NOT EXISTS (SELECT 1 FROM project_tasks p JOIN artifacts a ON a.workspaceId = p.workspaceId WHERE p.id = NEW.project_task_id AND a.id = NEW.artifact_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid project_task_artifacts workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER project_task_artifacts_references_update
BEFORE UPDATE OF project_task_id, artifact_id ON project_task_artifacts
WHEN NOT EXISTS (SELECT 1 FROM project_tasks p JOIN artifacts a ON a.workspaceId = p.workspaceId WHERE p.id = NEW.project_task_id AND a.id = NEW.artifact_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid project_task_artifacts workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER message_attachments_references_insert
BEFORE INSERT ON message_attachments
WHEN NOT EXISTS (SELECT 1 FROM messages m JOIN chats c ON c.id = m.chat_id JOIN artifacts a ON a.workspaceId = c.workspaceId WHERE m.id = NEW.message_id AND a.id = NEW.artifact_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid message_attachments workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER message_attachments_references_update
BEFORE UPDATE OF message_id, artifact_id ON message_attachments
WHEN NOT EXISTS (SELECT 1 FROM messages m JOIN chats c ON c.id = m.chat_id JOIN artifacts a ON a.workspaceId = c.workspaceId WHERE m.id = NEW.message_id AND a.id = NEW.artifact_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid message_attachments workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER bot_configurations_immutable
BEFORE UPDATE ON bot_configurations
BEGIN
  SELECT RAISE(ABORT, 'Bot configuration revisions are immutable');
END;
