CREATE TRIGGER workspaces_selection_insert
BEFORE INSERT ON workspaces
WHEN NEW.selectedWorktreeId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM worktrees w JOIN projects p ON p.id = w.project_id WHERE w.id = NEW.selectedWorktreeId AND p.workspaceId = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid workspaces workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER workspaces_selection_update
BEFORE UPDATE OF selectedWorktreeId ON workspaces
WHEN NEW.selectedWorktreeId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM worktrees w JOIN projects p ON p.id = w.project_id WHERE w.id = NEW.selectedWorktreeId AND p.workspaceId = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid workspaces workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER chat_members_actor_insert
BEFORE INSERT ON chat_members
WHEN NOT EXISTS (SELECT 1 FROM hub_settings WHERE ownerActorId = NEW.actor_id) AND NOT EXISTS (SELECT 1 FROM bot_profiles b JOIN chats c ON c.workspaceId = b.workspaceId WHERE b.actor_id = NEW.actor_id AND c.id = NEW.chat_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid chat_members workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER chat_members_actor_update
BEFORE UPDATE OF chat_id, actor_id ON chat_members
WHEN NOT EXISTS (SELECT 1 FROM hub_settings WHERE ownerActorId = NEW.actor_id) AND NOT EXISTS (SELECT 1 FROM bot_profiles b JOIN chats c ON c.workspaceId = b.workspaceId WHERE b.actor_id = NEW.actor_id AND c.id = NEW.chat_id)
BEGIN
  SELECT RAISE(ABORT, 'Invalid chat_members workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER bot_runs_references_insert
BEFORE INSERT ON bot_runs
WHEN NOT EXISTS (SELECT 1 FROM messages m JOIN chats c ON c.id = m.chat_id JOIN bot_profiles b ON b.workspaceId = c.workspaceId WHERE m.id = NEW.trigger_message_id AND b.actor_id = NEW.bot_actor_id)
  OR (NEW.reply_message_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM messages r JOIN messages m ON m.chat_id = r.chat_id WHERE r.id = NEW.reply_message_id AND m.id = NEW.trigger_message_id))
  OR (NEW.supersedes_run_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM bot_runs r JOIN messages p ON p.id = r.trigger_message_id JOIN messages m ON m.chat_id = p.chat_id WHERE r.id = NEW.supersedes_run_id AND m.id = NEW.trigger_message_id))
BEGIN
  SELECT RAISE(ABORT, 'Invalid bot_runs workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER bot_runs_references_update
BEFORE UPDATE OF trigger_message_id, bot_actor_id, reply_message_id, supersedes_run_id ON bot_runs
WHEN NOT EXISTS (SELECT 1 FROM messages m JOIN chats c ON c.id = m.chat_id JOIN bot_profiles b ON b.workspaceId = c.workspaceId WHERE m.id = NEW.trigger_message_id AND b.actor_id = NEW.bot_actor_id)
  OR (NEW.reply_message_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM messages r JOIN messages m ON m.chat_id = r.chat_id WHERE r.id = NEW.reply_message_id AND m.id = NEW.trigger_message_id))
  OR (NEW.supersedes_run_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM bot_runs r JOIN messages p ON p.id = r.trigger_message_id JOIN messages m ON m.chat_id = p.chat_id WHERE r.id = NEW.supersedes_run_id AND m.id = NEW.trigger_message_id))
BEGIN
  SELECT RAISE(ABORT, 'Invalid bot_runs workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER artifacts_references_insert
BEFORE INSERT ON artifacts
WHEN (NEW.project_task_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM project_tasks pt WHERE pt.id = NEW.project_task_id AND pt.workspaceId = NEW.workspaceId))
  OR (NEW.bot_run_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM bot_runs r JOIN bot_profiles b ON b.actor_id = r.bot_actor_id WHERE r.id = NEW.bot_run_id AND b.workspaceId = NEW.workspaceId))
  OR (NEW.coding_run_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM coding_runs r JOIN project_tasks pt ON pt.project_id = r.project_id AND pt.task_id = r.task_id WHERE r.id = NEW.coding_run_id AND pt.workspaceId = NEW.workspaceId AND (NEW.project_task_id IS NULL OR pt.id = NEW.project_task_id)))
  OR (NEW.bot_run_id IS NOT NULL AND NEW.coding_run_id IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'Invalid artifacts workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER artifacts_references_update
BEFORE UPDATE OF workspaceId, project_task_id, bot_run_id, coding_run_id ON artifacts
WHEN (NEW.project_task_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM project_tasks pt WHERE pt.id = NEW.project_task_id AND pt.workspaceId = NEW.workspaceId))
  OR (NEW.bot_run_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM bot_runs r JOIN bot_profiles b ON b.actor_id = r.bot_actor_id WHERE r.id = NEW.bot_run_id AND b.workspaceId = NEW.workspaceId))
  OR (NEW.coding_run_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM coding_runs r JOIN project_tasks pt ON pt.project_id = r.project_id AND pt.task_id = r.task_id WHERE r.id = NEW.coding_run_id AND pt.workspaceId = NEW.workspaceId AND (NEW.project_task_id IS NULL OR pt.id = NEW.project_task_id)))
  OR (NEW.bot_run_id IS NOT NULL AND NEW.coding_run_id IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'Invalid artifacts workspace reference');
END;
