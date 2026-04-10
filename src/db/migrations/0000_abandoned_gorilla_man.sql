CREATE TABLE `activities` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`strava_id` text NOT NULL,
	`athlete_id` text NOT NULL,
	`name` text,
	`sport_type` text,
	`start_date` integer,
	`start_date_local` integer,
	`timezone` text,
	`distance` real,
	`moving_time` integer,
	`elapsed_time` integer,
	`total_elevation` real,
	`average_speed` real,
	`max_speed` real,
	`average_heartrate` real,
	`max_heartrate` real,
	`average_cadence` real,
	`suffer_score` integer,
	`perceived_exertion` integer,
	`workout_type` integer,
	`description` text,
	`gear_id` text,
	`splits_metric` text,
	`laps` text,
	`best_efforts` text,
	`pr_rank` integer,
	`synced_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `activities_strava_id_unique` ON `activities` (`strava_id`);--> statement-breakpoint
CREATE TABLE `athletes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`strava_id` text NOT NULL,
	`firstname` text,
	`lastname` text,
	`city` text,
	`country` text,
	`sex` text,
	`ftp` integer,
	`weight` real,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `athletes_strava_id_unique` ON `athletes` (`strava_id`);--> statement-breakpoint
CREATE TABLE `oauth_tokens` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`athlete_id` text NOT NULL,
	`access_token` text NOT NULL,
	`refresh_token` text NOT NULL,
	`expires_at` integer NOT NULL,
	`scope` text,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `weekly_summaries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`athlete_id` text NOT NULL,
	`week_start` integer NOT NULL,
	`runs` integer,
	`total_distance` real,
	`total_time` integer,
	`total_elevation` real,
	`avg_heartrate` real,
	`long_run_dist` real,
	`easy_runs` integer,
	`hard_runs` integer,
	`created_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `weekly_summaries_athlete_id_week_start_unique` ON `weekly_summaries` (`athlete_id`,`week_start`);