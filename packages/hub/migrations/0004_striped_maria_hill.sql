ALTER TABLE `coding_runs` ADD `delivery_status` text DEFAULT 'pending' NOT NULL;
--> statement-breakpoint
UPDATE coding_runs SET delivery_status = 'accepted' WHERE status = 'running';
--> statement-breakpoint
UPDATE tasks SET status = CASE WHEN status = 'running' THEN 'in_progress' ELSE 'todo' END
WHERE status IN ('queued', 'running', 'stopped', 'failed', 'interrupted');
