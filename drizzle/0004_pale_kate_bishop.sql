CREATE TABLE `busy_cache` (
	`account_id` integer NOT NULL,
	`window_start` text NOT NULL,
	`window_end` text NOT NULL,
	`blocks` text NOT NULL,
	`fetched_at` text NOT NULL,
	PRIMARY KEY(`account_id`, `window_start`, `window_end`),
	FOREIGN KEY (`account_id`) REFERENCES `calendar_accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `calendar_accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`provider` text NOT NULL,
	`provider_user_id` text NOT NULL,
	`refresh_token` text NOT NULL,
	`scopes` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`add_events` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_accounts_user_provider_idx` ON `calendar_accounts` (`user_id`,`provider`);--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_accounts_provider_user_idx` ON `calendar_accounts` (`provider`,`provider_user_id`);--> statement-breakpoint
ALTER TABLE `events` ADD `outside_provider` text;--> statement-breakpoint
ALTER TABLE `events` ADD `outside_id` text;