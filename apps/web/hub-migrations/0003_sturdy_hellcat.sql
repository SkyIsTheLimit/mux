CREATE TABLE `message_attachments` (
	`message_id` text NOT NULL,
	`artifact_id` text NOT NULL,
	PRIMARY KEY(`message_id`, `artifact_id`),
	FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`artifact_id`) REFERENCES `artifacts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `message_attachments_artifact` ON `message_attachments` (`artifact_id`);