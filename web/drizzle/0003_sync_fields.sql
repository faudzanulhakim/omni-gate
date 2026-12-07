ALTER TABLE `accounts` ADD COLUMN `sync_id` TEXT;
--> statement-breakpoint
ALTER TABLE `accounts` ADD COLUMN `updated_at` INTEGER;
--> statement-breakpoint
ALTER TABLE `accounts` ADD COLUMN `deleted_at` INTEGER;
--> statement-breakpoint
ALTER TABLE `custom_services` ADD COLUMN `sync_id` TEXT;
--> statement-breakpoint
ALTER TABLE `custom_services` ADD COLUMN `updated_at` INTEGER;
--> statement-breakpoint
ALTER TABLE `custom_services` ADD COLUMN `deleted_at` INTEGER;
