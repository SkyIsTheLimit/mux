ALTER TABLE `users` ADD `actorId` text REFERENCES actors(id);--> statement-breakpoint
CREATE UNIQUE INDEX `users_actorId_unique` ON `users` (`actorId`);
--> statement-breakpoint
UPDATE users SET actorId = (SELECT ownerActorId FROM hub_settings WHERE ownerUserId = users.id)
WHERE EXISTS (SELECT 1 FROM hub_settings WHERE ownerUserId = users.id);
