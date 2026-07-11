CREATE TABLE `personnel` (
	`id` text PRIMARY KEY NOT NULL,
	`employee_no` text NOT NULL,
	`name` text NOT NULL,
	`gender` text DEFAULT '未填写' NOT NULL,
	`school` text DEFAULT '' NOT NULL,
	`department` text DEFAULT '' NOT NULL,
	`position` text DEFAULT '' NOT NULL,
	`status` text DEFAULT '在职' NOT NULL,
	`join_date` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `personnel_employee_no_unique` ON `personnel` (`employee_no`);--> statement-breakpoint
CREATE INDEX `personnel_name_idx` ON `personnel` (`name`);--> statement-breakpoint
CREATE INDEX `personnel_status_idx` ON `personnel` (`status`);--> statement-breakpoint
CREATE INDEX `personnel_department_idx` ON `personnel` (`department`);--> statement-breakpoint
CREATE TABLE `personnel_contacts` (
	`personnel_id` text PRIMARY KEY NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`emergency_contact` text DEFAULT '' NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`personnel_id`) REFERENCES `personnel`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `personnel_contacts_phone_idx` ON `personnel_contacts` (`phone`);--> statement-breakpoint
CREATE INDEX `personnel_contacts_email_idx` ON `personnel_contacts` (`email`);