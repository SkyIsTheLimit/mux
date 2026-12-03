CREATE TABLE `actors` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`display_name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `artifacts` (
	`id` text PRIMARY KEY NOT NULL,
	`workspaceId` text NOT NULL,
	`project_task_id` text,
	`object_key` text NOT NULL,
	`bot_run_id` text,
	`coding_run_id` text,
	`filename` text NOT NULL,
	`category` text NOT NULL,
	`media_type` text NOT NULL,
	`preview` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_task_id`) REFERENCES `project_tasks`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`bot_run_id`) REFERENCES `bot_runs`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`coding_run_id`) REFERENCES `coding_runs`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `artifacts_object_key_unique` ON `artifacts` (`object_key`);--> statement-breakpoint
CREATE INDEX `artifacts_workspace_time` ON `artifacts` (`workspaceId`,`created_at`);--> statement-breakpoint
CREATE TABLE `bot_profiles` (
	`workspaceId` text NOT NULL,
	`actor_id` text PRIMARY KEY NOT NULL,
	`instructions` text NOT NULL,
	`model` text NOT NULL,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `actors`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `bot_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`trigger_message_id` text NOT NULL,
	`bot_actor_id` text NOT NULL,
	`supersedes_run_id` text,
	`reply_message_id` text,
	`status` text NOT NULL,
	FOREIGN KEY (`trigger_message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`bot_actor_id`) REFERENCES `bot_profiles`(`actor_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`supersedes_run_id`) REFERENCES `bot_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reply_message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `chat_members` (
	`chat_id` text NOT NULL,
	`actor_id` text NOT NULL,
	PRIMARY KEY(`chat_id`, `actor_id`),
	FOREIGN KEY (`chat_id`) REFERENCES `chats`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `actors`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `chats` (
	`workspaceId` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chats_workspaceId_unique` ON `chats` (`workspaceId`);--> statement-breakpoint
CREATE TABLE `coding_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text NOT NULL,
	`status` text NOT NULL,
	`started_at` integer NOT NULL,
	`dispatchedAt` integer,
	`finished_at` integer,
	FOREIGN KEY (`project_id`,`task_id`) REFERENCES `project_tasks`(`project_id`,`task_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `coding_runs_project_time` ON `coding_runs` (`project_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `hub_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`ownerUserId` text NOT NULL,
	`ownerActorId` text NOT NULL,
	`origin` text NOT NULL,
	`port` integer NOT NULL,
	`secret` text NOT NULL,
	FOREIGN KEY (`ownerUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`ownerActorId`) REFERENCES `actors`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "one_hub" CHECK("hub_settings"."id" = 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hub_settings_ownerActorId_unique` ON `hub_settings` (`ownerActorId`);--> statement-breakpoint
CREATE TABLE `machines` (
	`id` text PRIMARY KEY NOT NULL,
	`tokenDigest` text NOT NULL,
	`name` text NOT NULL,
	`last_seen_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `machines_tokenDigest_unique` ON `machines` (`tokenDigest`);--> statement-breakpoint
CREATE TABLE `messages` (
	`id` text PRIMARY KEY NOT NULL,
	`chat_id` text NOT NULL,
	`author_actor_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`chat_id`) REFERENCES `chats`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`chat_id`,`author_actor_id`) REFERENCES `chat_members`(`chat_id`,`actor_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `messages_chat_time` ON `messages` (`chat_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `project_tasks` (
	`id` text NOT NULL,
	`workspaceId` text NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text NOT NULL,
	`worktree_id` text NOT NULL,
	PRIMARY KEY(`project_id`, `task_id`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_id`,`workspaceId`) REFERENCES `projects`(`id`,`workspaceId`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`,`workspaceId`) REFERENCES `tasks`(`id`,`workspaceId`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_id`,`worktree_id`) REFERENCES `worktrees`(`project_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_tasks_id_unique` ON `project_tasks` (`id`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`workspaceId` text NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `projects_id_workspaceId_unique` ON `projects` (`id`,`workspaceId`);--> statement-breakpoint
CREATE TABLE `run_events` (
	`coding_run_id` text NOT NULL,
	`sequence` integer NOT NULL,
	`kind` text NOT NULL,
	`payload` text NOT NULL,
	`occurred_at` integer NOT NULL,
	PRIMARY KEY(`coding_run_id`, `sequence`),
	FOREIGN KEY (`coding_run_id`) REFERENCES `coding_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `satellite_invites` (
	`digest` text PRIMARY KEY NOT NULL,
	`expiresAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tasks` (
	`workspaceId` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`updated_at` integer DEFAULT 0 NOT NULL,
	`status` text NOT NULL,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tasks_id_workspaceId_unique` ON `tasks` (`id`,`workspaceId`);--> statement-breakpoint
CREATE TABLE `workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`selectedWorktreeId` text,
	FOREIGN KEY (`selectedWorktreeId`) REFERENCES `worktrees`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `worktrees` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`machine_id` text NOT NULL,
	`local_path` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`machine_id`) REFERENCES `machines`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `worktrees_project_id_id_unique` ON `worktrees` (`project_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `worktrees_project_id_machine_id_local_path_unique` ON `worktrees` (`project_id`,`machine_id`,`local_path`);--> statement-breakpoint
CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`accountId` text NOT NULL,
	`providerId` text NOT NULL,
	`password` text,
	`accessToken` text,
	`refreshToken` text,
	`idToken` text,
	`accessTokenExpiresAt` integer,
	`refreshTokenExpiresAt` integer,
	`scope` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`token` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`ipAddress` text,
	`userAgent` text,
	FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_unique` ON `sessions` (`token`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`emailVerified` integer NOT NULL,
	`image` text,
	`username` text,
	`displayUsername` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
