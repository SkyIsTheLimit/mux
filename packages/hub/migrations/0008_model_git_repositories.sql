DROP TRIGGER workspaces_selection_insert;
--> statement-breakpoint
DROP TRIGGER workspaces_selection_update;
--> statement-breakpoint
DROP TRIGGER coding_runs_target_insert;
--> statement-breakpoint
DROP TRIGGER coding_runs_target_immutable;
--> statement-breakpoint
PRAGMA legacy_alter_table = ON;
--> statement-breakpoint
ALTER TABLE git_remotes RENAME TO __legacy_git_remotes;
--> statement-breakpoint
CREATE TABLE git_remotes (
  id TEXT PRIMARY KEY NOT NULL,
  git_local_repository_id TEXT NOT NULL REFERENCES git_local_repositories(id),
  name TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX git_remotes_git_local_repository_id_name_unique ON git_remotes (git_local_repository_id, name);
--> statement-breakpoint
CREATE TABLE `local_folders` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`machine_id` text NOT NULL,
	`local_path` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`machine_id`) REFERENCES `machines`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `local_folders_project_id_machine_id_local_path_unique` ON `local_folders` (`project_id`,`machine_id`,`local_path`);--> statement-breakpoint
CREATE UNIQUE INDEX `local_folders_id_project_id_machine_id_unique` ON `local_folders` (`id`,`project_id`,`machine_id`);--> statement-breakpoint
CREATE TABLE `git_local_repositories` (
	`id` text PRIMARY KEY NOT NULL,
	`machine_id` text NOT NULL,
	`git_common_dir` text NOT NULL,
	FOREIGN KEY (`machine_id`) REFERENCES `machines`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `git_local_repositories_machine_id_git_common_dir_unique` ON `git_local_repositories` (`machine_id`,`git_common_dir`);--> statement-breakpoint
CREATE TABLE `git_remote_repositories` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`provider_host` text NOT NULL,
	`provider_repository_id` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `git_remote_repositories_provider_provider_host_provider_repository_id_unique` ON `git_remote_repositories` (`provider`,`provider_host`,`provider_repository_id`);--> statement-breakpoint
CREATE TABLE `git_remote_urls` (
	`id` text PRIMARY KEY NOT NULL,
	`git_remote_id` text NOT NULL,
	`kind` text NOT NULL,
	`ordinal` integer NOT NULL,
	`url` text NOT NULL,
	`git_remote_repository_id` text,
	FOREIGN KEY (`git_remote_id`) REFERENCES `git_remotes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`git_remote_repository_id`) REFERENCES `git_remote_repositories`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "git_remote_url_kind" CHECK("git_remote_urls"."kind" IN ('url', 'pushurl')),
	CONSTRAINT "git_remote_url_ordinal" CHECK("git_remote_urls"."ordinal" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `git_remote_urls_git_remote_id_kind_ordinal_unique` ON `git_remote_urls` (`git_remote_id`,`kind`,`ordinal`);--> statement-breakpoint
CREATE TABLE `git_worktrees` (
	`id` text PRIMARY KEY NOT NULL,
	`git_local_repository_id` text NOT NULL,
	`root_path` text NOT NULL,
	`is_main` integer NOT NULL,
	`local_folder_id` text,
	FOREIGN KEY (`git_local_repository_id`) REFERENCES `git_local_repositories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`local_folder_id`) REFERENCES `local_folders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `git_worktrees_local_folder_id_unique` ON `git_worktrees` (`local_folder_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `git_worktrees_git_local_repository_id_root_path_unique` ON `git_worktrees` (`git_local_repository_id`,`root_path`);--> statement-breakpoint

INSERT INTO local_folders (id, project_id, machine_id, local_path)
SELECT id, project_id, machine_id, local_path FROM linked_folders ORDER BY rowid;
--> statement-breakpoint
INSERT INTO git_local_repositories (id, machine_id, git_common_dir)
SELECT id, machine_id, git_common_dir FROM local_checkouts ORDER BY rowid;
--> statement-breakpoint
INSERT INTO git_worktrees (id, git_local_repository_id, root_path, is_main, local_folder_id)
SELECT w.id, w.local_checkout_id, w.local_path, w.is_main,
  (SELECT f.id FROM linked_folders f
   WHERE f.local_checkout_id = w.local_checkout_id AND f.local_path = w.local_path
   ORDER BY f.rowid LIMIT 1)
FROM worktrees w ORDER BY w.rowid;
--> statement-breakpoint
-- The old locator was normalized, not a configured URL. Rediscover URLs when the Satellite connects.
INSERT INTO git_remotes (id, git_local_repository_id, name)
SELECT lower(hex(randomblob(16))), local_checkout_id, name FROM checkout_remotes;
--> statement-breakpoint
CREATE TABLE `__new_coding_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text NOT NULL,
	`local_folder_id` text NOT NULL,
	`worktree_id` text,
	`target_machine_id` text NOT NULL,
	`target_local_path` text NOT NULL,
	`status` text NOT NULL,
	`started_at` integer NOT NULL,
	`dispatchedAt` integer,
	`delivery_status` text DEFAULT 'pending' NOT NULL,
	`finished_at` integer,
	FOREIGN KEY (`worktree_id`) REFERENCES `git_worktrees`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target_machine_id`) REFERENCES `machines`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_id`,`task_id`) REFERENCES `project_tasks`(`project_id`,`task_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`local_folder_id`,`project_id`,`target_machine_id`) REFERENCES `local_folders`(`id`,`project_id`,`machine_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_coding_runs`("id", "project_id", "task_id", "local_folder_id", "worktree_id", "target_machine_id", "target_local_path", "status", "started_at", "dispatchedAt", "delivery_status", "finished_at") SELECT "id", "project_id", "task_id", "linked_folder_id", "worktree_id", "target_machine_id", "target_local_path", "status", "started_at", "dispatchedAt", "delivery_status", "finished_at" FROM `coding_runs`;--> statement-breakpoint
DROP TABLE `coding_runs`;--> statement-breakpoint
ALTER TABLE `__new_coding_runs` RENAME TO `coding_runs`;--> statement-breakpoint
CREATE INDEX `coding_runs_project_time` ON `coding_runs` (`project_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `__new_workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`selectedWorktreeId` text,
	`hub_id` integer NOT NULL,
	FOREIGN KEY (`selectedWorktreeId`) REFERENCES `git_worktrees`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hub_id`) REFERENCES `hubs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_workspaces`("id", "name", "description", "selectedWorktreeId", "hub_id") SELECT "id", "name", "description", "selectedWorktreeId", "hub_id" FROM `workspaces`;--> statement-breakpoint
DROP TABLE `workspaces`;--> statement-breakpoint
ALTER TABLE `__new_workspaces` RENAME TO `workspaces`;--> statement-breakpoint
DROP TABLE checkout_remotes;
--> statement-breakpoint
DROP TABLE __legacy_git_remotes;
--> statement-breakpoint
DROP TABLE linked_folders;
--> statement-breakpoint
DROP TABLE worktrees;
--> statement-breakpoint
DROP TABLE local_checkouts;
--> statement-breakpoint
PRAGMA legacy_alter_table = OFF;
--> statement-breakpoint
CREATE TRIGGER coding_runs_target_immutable BEFORE UPDATE OF project_id, task_id, local_folder_id, worktree_id, target_machine_id, target_local_path ON coding_runs
BEGIN
  SELECT RAISE(ABORT, 'A coding run target cannot change');
END;
--> statement-breakpoint
CREATE VIEW git_folder_worktrees AS
SELECT f.id AS local_folder_id, sibling.id AS worktree_id
FROM local_folders f
JOIN git_worktrees sibling ON sibling.git_local_repository_id = (
  SELECT root.git_local_repository_id FROM git_worktrees root
  JOIN git_local_repositories repo ON repo.id = root.git_local_repository_id
  WHERE repo.machine_id = f.machine_id AND (
    root.local_folder_id = f.id OR
    substr(replace(f.local_path, char(92), '/') || '/', 1, length(rtrim(replace(root.root_path, char(92), '/'), '/') || '/')) =
      rtrim(replace(root.root_path, char(92), '/'), '/') || '/'
  )
  ORDER BY (root.local_folder_id IS f.id) DESC, length(root.root_path) DESC, root.id
  LIMIT 1
);
--> statement-breakpoint
CREATE TRIGGER coding_runs_target_insert BEFORE INSERT ON coding_runs
WHEN NOT EXISTS (
  SELECT 1 FROM local_folders f WHERE f.id = NEW.local_folder_id AND
  ((NEW.worktree_id IS NULL AND NEW.target_local_path = f.local_path) OR EXISTS (
    SELECT 1 FROM git_folder_worktrees link JOIN git_worktrees w ON w.id = link.worktree_id
    WHERE link.local_folder_id = f.id AND w.id = NEW.worktree_id AND w.root_path = NEW.target_local_path
  ))
)
BEGIN
  SELECT RAISE(ABORT, 'Coding run target does not match its local folder');
END;
--> statement-breakpoint
CREATE TRIGGER workspaces_selection_update BEFORE UPDATE OF selectedWorktreeId ON workspaces
WHEN NEW.selectedWorktreeId IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM git_folder_worktrees link
  JOIN local_folders f ON f.id = link.local_folder_id
  JOIN projects p ON p.id = f.project_id
  WHERE link.worktree_id = NEW.selectedWorktreeId AND p.workspaceId = NEW.id
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid workspaces workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER workspaces_selection_insert BEFORE INSERT ON workspaces
WHEN NEW.selectedWorktreeId IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'Invalid workspaces workspace reference');
END;
--> statement-breakpoint
CREATE TRIGGER git_worktrees_root_insert BEFORE INSERT ON git_worktrees
WHEN NEW.local_folder_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM local_folders f JOIN git_local_repositories r ON r.machine_id = f.machine_id
  WHERE f.id = NEW.local_folder_id AND r.id = NEW.git_local_repository_id AND f.local_path = NEW.root_path
)
BEGIN
  SELECT RAISE(ABORT, 'Git worktree root does not match its local folder');
END;
--> statement-breakpoint
CREATE TRIGGER git_worktrees_root_update BEFORE UPDATE OF local_folder_id, root_path, git_local_repository_id ON git_worktrees
WHEN NEW.local_folder_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM local_folders f JOIN git_local_repositories r ON r.machine_id = f.machine_id
  WHERE f.id = NEW.local_folder_id AND r.id = NEW.git_local_repository_id AND f.local_path = NEW.root_path
)
BEGIN
  SELECT RAISE(ABORT, 'Git worktree root does not match its local folder');
END;
--> statement-breakpoint
ALTER TABLE `chat_members` ADD `is_default_responder` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `chat_members_one_default_responder` ON `chat_members` (`chat_id`) WHERE "chat_members"."is_default_responder" = 1;--> statement-breakpoint
ALTER TABLE `messages` ADD `addressed_bot_actor_id` text REFERENCES actors(id);
