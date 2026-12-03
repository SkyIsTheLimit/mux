CREATE TABLE `message_mentions` (
	`message_id` text NOT NULL,
	`start_offset` integer NOT NULL,
	`end_offset` integer NOT NULL,
	`mentioned_actor_id` text NOT NULL,
	PRIMARY KEY(`message_id`, `start_offset`),
	FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`mentioned_actor_id`) REFERENCES `actors`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `messages` ADD COLUMN `reply_to_message_id` text REFERENCES `messages`(`id`) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE `messages` DROP COLUMN `addressed_bot_actor_id`;
--> statement-breakpoint
UPDATE `messages` AS reply
SET reply_to_message_id = (
  SELECT trigger.id
  FROM bot_runs AS run
  JOIN messages AS trigger ON trigger.id = run.trigger_message_id
  WHERE run.reply_message_id = reply.id AND trigger.chat_id = reply.chat_id
  ORDER BY run.started_at DESC, run.id
  LIMIT 1
)
WHERE reply.id IN (SELECT reply_message_id FROM bot_runs);
