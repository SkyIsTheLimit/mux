ALTER TABLE `chats` ADD `title` text;
--> statement-breakpoint
UPDATE `chats` SET `title` = 'Workspace Chat' WHERE `title` IS NULL;
