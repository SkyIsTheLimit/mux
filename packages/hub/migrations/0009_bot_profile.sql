ALTER TABLE `bots` ADD `name` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `bots` ADD `title` text DEFAULT '' NOT NULL;
--> statement-breakpoint
UPDATE `bots`
SET `name` = (SELECT `display_name` FROM `actors` WHERE `actors`.`id` = `bots`.`actor_id`);
