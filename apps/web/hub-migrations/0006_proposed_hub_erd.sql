PRAGMA legacy_alter_table = ON;
--> statement-breakpoint
CREATE TABLE `checkout_remotes` (
	`local_checkout_id` text NOT NULL,
	`name` text NOT NULL,
	`git_remote_id` text NOT NULL,
	PRIMARY KEY(`local_checkout_id`, `name`),
	FOREIGN KEY (`local_checkout_id`) REFERENCES `local_checkouts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`git_remote_id`) REFERENCES `git_remotes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `git_remotes` (
	`id` text PRIMARY KEY NOT NULL,
	`repository_locator` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `git_remotes_repository_locator_unique` ON `git_remotes` (`repository_locator`);--> statement-breakpoint
CREATE TABLE `hubs` (
	`id` integer PRIMARY KEY NOT NULL,
	`ownerUserId` text NOT NULL,
	`origin` text NOT NULL,
	`port` integer NOT NULL,
	`secret` text NOT NULL,
	FOREIGN KEY (`ownerUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "one_hub" CHECK("hubs"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `linked_folders` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`machine_id` text NOT NULL,
	`local_path` text NOT NULL,
	`local_checkout_id` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`machine_id`) REFERENCES `machines`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`local_checkout_id`) REFERENCES `local_checkouts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`local_checkout_id`,`machine_id`) REFERENCES `local_checkouts`(`id`,`machine_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `linked_folders_project_id_machine_id_local_path_unique` ON `linked_folders` (`project_id`,`machine_id`,`local_path`);--> statement-breakpoint
CREATE UNIQUE INDEX `linked_folders_id_project_id_machine_id_unique` ON `linked_folders` (`id`,`project_id`,`machine_id`);--> statement-breakpoint
CREATE TABLE `local_checkouts` (
	`id` text PRIMARY KEY NOT NULL,
	`machine_id` text NOT NULL,
	`git_common_dir` text NOT NULL,
	FOREIGN KEY (`machine_id`) REFERENCES `machines`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `local_checkouts_machine_id_git_common_dir_unique` ON `local_checkouts` (`machine_id`,`git_common_dir`);--> statement-breakpoint
CREATE UNIQUE INDEX `local_checkouts_id_machine_id_unique` ON `local_checkouts` (`id`,`machine_id`);--> statement-breakpoint
CREATE TABLE `satellites` (
	`id` text PRIMARY KEY NOT NULL,
	`hub_id` integer NOT NULL,
	`machine_id` text NOT NULL,
	`token_digest` text NOT NULL,
	`last_seen_at` integer NOT NULL,
	FOREIGN KEY (`hub_id`) REFERENCES `hubs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`machine_id`) REFERENCES `machines`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `satellites_machine_id_unique` ON `satellites` (`machine_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `satellites_token_digest_unique` ON `satellites` (`token_digest`);--> statement-breakpoint
INSERT INTO hubs (id, ownerUserId, origin, port, secret)
SELECT id, ownerUserId, origin, port, secret FROM hub_settings;
--> statement-breakpoint
UPDATE users SET actorId = (SELECT ownerActorId FROM hub_settings WHERE ownerUserId = users.id)
WHERE actorId IS NULL AND id IN (SELECT ownerUserId FROM hub_settings);
--> statement-breakpoint
INSERT INTO satellites (id, hub_id, machine_id, token_digest, last_seen_at)
SELECT id, 1, id, tokenDigest, last_seen_at FROM machines WHERE tokenDigest NOT LIKE 'legacy:%';
--> statement-breakpoint
-- The old rows did not reliably distinguish Git from plain folders. Keep paths as links
-- and let the Satellite discover the real Git common directory on its next scan.
INSERT INTO linked_folders (id, project_id, machine_id, local_path)
SELECT w.id, w.project_id, w.machine_id, w.local_path FROM worktrees w
ORDER BY EXISTS (SELECT 1 FROM workspaces WHERE selectedWorktreeId = w.id) DESC, w.rowid;
--> statement-breakpoint
CREATE TEMP TABLE mux_prior_run_targets AS
SELECT pt.project_id, pt.task_id, w.id AS folder_id, w.machine_id, w.local_path
FROM project_tasks pt JOIN worktrees w ON w.id = pt.worktree_id;
--> statement-breakpoint
DROP TRIGGER workspaces_selection_insert;
--> statement-breakpoint
DROP TRIGGER workspaces_selection_update;
--> statement-breakpoint
DROP TABLE `hub_settings`;--> statement-breakpoint
CREATE TABLE `__new_project_tasks` (
	`id` text NOT NULL,
	`workspaceId` text NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text NOT NULL,
	PRIMARY KEY(`project_id`, `task_id`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_id`,`workspaceId`) REFERENCES `projects`(`id`,`workspaceId`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`,`workspaceId`) REFERENCES `tasks`(`id`,`workspaceId`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_project_tasks`("id", "workspaceId", "project_id", "task_id") SELECT "id", "workspaceId", "project_id", "task_id" FROM `project_tasks`;--> statement-breakpoint
DROP TABLE `project_tasks`;--> statement-breakpoint
ALTER TABLE `__new_project_tasks` RENAME TO `project_tasks`;--> statement-breakpoint
CREATE UNIQUE INDEX `project_tasks_id_unique` ON `project_tasks` (`id`);--> statement-breakpoint
CREATE TABLE `__new_worktrees` (
	`id` text PRIMARY KEY NOT NULL,
	`local_checkout_id` text NOT NULL,
	`local_path` text NOT NULL,
	`is_main` integer NOT NULL,
	FOREIGN KEY (`local_checkout_id`) REFERENCES `local_checkouts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
DROP TABLE `worktrees`;--> statement-breakpoint
ALTER TABLE `__new_worktrees` RENAME TO `worktrees`;--> statement-breakpoint
CREATE INDEX `worktrees_checkout` ON `worktrees` (`local_checkout_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `worktrees_local_checkout_id_local_path_unique` ON `worktrees` (`local_checkout_id`,`local_path`);--> statement-breakpoint
CREATE UNIQUE INDEX `worktrees_id_local_checkout_id_unique` ON `worktrees` (`id`,`local_checkout_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `worktrees_id_local_path_unique` ON `worktrees` (`id`,`local_path`);--> statement-breakpoint
CREATE TABLE __new_machines (id text PRIMARY KEY NOT NULL, name text NOT NULL);
--> statement-breakpoint
INSERT INTO __new_machines (id, name) SELECT id, name FROM machines;
--> statement-breakpoint
DROP TABLE machines;
--> statement-breakpoint
ALTER TABLE __new_machines RENAME TO machines;
--> statement-breakpoint
CREATE TABLE `__new_coding_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text NOT NULL,
	`linked_folder_id` text NOT NULL,
	`worktree_id` text,
	`target_machine_id` text NOT NULL,
	`target_local_path` text NOT NULL,
	`status` text NOT NULL,
	`started_at` integer NOT NULL,
	`dispatchedAt` integer,
	`delivery_status` text DEFAULT 'pending' NOT NULL,
	`finished_at` integer,
	FOREIGN KEY (`worktree_id`) REFERENCES `worktrees`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target_machine_id`) REFERENCES `machines`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_id`,`task_id`) REFERENCES `project_tasks`(`project_id`,`task_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`linked_folder_id`,`project_id`,`target_machine_id`) REFERENCES `linked_folders`(`id`,`project_id`,`machine_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO __new_coding_runs
  (id, project_id, task_id, linked_folder_id, worktree_id, target_machine_id, target_local_path,
   status, started_at, dispatchedAt, delivery_status, finished_at)
SELECT r.id, r.project_id, r.task_id, t.folder_id, NULL, t.machine_id, t.local_path,
       r.status, r.started_at, r.dispatchedAt, r.delivery_status, r.finished_at
FROM coding_runs r LEFT JOIN mux_prior_run_targets t USING (project_id, task_id);
--> statement-breakpoint
DROP TABLE mux_prior_run_targets;
--> statement-breakpoint
DROP TABLE `coding_runs`;--> statement-breakpoint
ALTER TABLE `__new_coding_runs` RENAME TO `coding_runs`;--> statement-breakpoint
CREATE INDEX `coding_runs_project_time` ON `coding_runs` (`project_id`,`started_at`);--> statement-breakpoint
ALTER TABLE `satellite_invites` ADD `satellite_id` text REFERENCES satellites(id);--> statement-breakpoint
CREATE UNIQUE INDEX `satellite_invites_satellite_id_unique` ON `satellite_invites` (`satellite_id`);--> statement-breakpoint
CREATE TABLE __new_workspaces (
  id text PRIMARY KEY NOT NULL,
  name text NOT NULL,
  description text NOT NULL,
  selectedWorktreeId text REFERENCES worktrees(id),
  hub_id integer NOT NULL REFERENCES hubs(id)
);
--> statement-breakpoint
INSERT INTO __new_workspaces (id, name, description, hub_id) SELECT id, name, description, 1 FROM workspaces;
--> statement-breakpoint
DROP TABLE workspaces;
--> statement-breakpoint
ALTER TABLE __new_workspaces RENAME TO workspaces;
--> statement-breakpoint
CREATE TRIGGER workspaces_selection_insert BEFORE INSERT ON workspaces
WHEN NEW.selectedWorktreeId IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM worktrees w JOIN linked_folders f USING (local_checkout_id)
  JOIN projects p ON p.id = f.project_id WHERE w.id = NEW.selectedWorktreeId AND p.workspaceId = NEW.id
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid workspaces workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER workspaces_selection_update BEFORE UPDATE OF selectedWorktreeId ON workspaces
WHEN NEW.selectedWorktreeId IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM worktrees w JOIN linked_folders f USING (local_checkout_id)
  JOIN projects p ON p.id = f.project_id WHERE w.id = NEW.selectedWorktreeId AND p.workspaceId = NEW.id
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid workspaces workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER coding_runs_target_insert BEFORE INSERT ON coding_runs
WHEN NOT EXISTS (
  SELECT 1 FROM linked_folders f LEFT JOIN worktrees w
    ON w.id = NEW.worktree_id AND w.local_checkout_id = f.local_checkout_id
  WHERE f.id = NEW.linked_folder_id AND
    ((NEW.worktree_id IS NULL AND f.local_path = NEW.target_local_path) OR
     (w.id IS NOT NULL AND w.local_path = NEW.target_local_path))
)
BEGIN
  SELECT RAISE(ABORT, 'Coding run target does not match its linked folder');
END;
--> statement-breakpoint
CREATE TRIGGER coding_runs_target_immutable BEFORE UPDATE OF project_id, task_id, linked_folder_id, worktree_id, target_machine_id, target_local_path ON coding_runs
BEGIN
  SELECT RAISE(ABORT, 'A coding run target cannot change');
END;

--> statement-breakpoint
DROP TRIGGER chat_members_actor_insert;
--> statement-breakpoint
CREATE TRIGGER chat_members_actor_insert BEFORE INSERT ON chat_members
WHEN NOT EXISTS (
  SELECT 1 FROM chats c JOIN workspaces w ON w.id = c.workspaceId
  JOIN hubs h ON h.id = w.hub_id JOIN users u ON u.id = h.ownerUserId
  WHERE c.id = NEW.chat_id AND u.actorId = NEW.actor_id
) AND NOT EXISTS (
  SELECT 1 FROM bots b JOIN chats c ON c.workspaceId = b.workspaceId
  WHERE b.actor_id = NEW.actor_id AND c.id = NEW.chat_id
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid chat member workspace reference');
END;
--> statement-breakpoint
DROP TRIGGER chat_members_actor_update;
--> statement-breakpoint
CREATE TRIGGER chat_members_actor_update BEFORE UPDATE OF chat_id, actor_id ON chat_members
WHEN NOT EXISTS (
  SELECT 1 FROM chats c JOIN workspaces w ON w.id = c.workspaceId
  JOIN hubs h ON h.id = w.hub_id JOIN users u ON u.id = h.ownerUserId
  WHERE c.id = NEW.chat_id AND u.actorId = NEW.actor_id
) AND NOT EXISTS (
  SELECT 1 FROM bots b JOIN chats c ON c.workspaceId = b.workspaceId
  WHERE b.actor_id = NEW.actor_id AND c.id = NEW.chat_id
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid chat member workspace reference');
END;
--> statement-breakpoint
PRAGMA legacy_alter_table = OFF;
