ALTER TABLE "organizations" ADD COLUMN "organization_type" varchar(32) DEFAULT 'ONLINE_ACADEMY' NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "visibility" varchar(32) DEFAULT 'PUBLIC' NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "default_language" varchar(16) DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "timezone" varchar(64) DEFAULT 'UTC' NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "date_format" varchar(32) DEFAULT 'YYYY-MM-DD' NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "primary_color" varchar(16);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "features" jsonb DEFAULT '{"quizzes":true,"assignments":true,"resources":true,"selfEnrollment":true,"progressTracking":true}'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_organizations_visibility" ON "organizations" USING btree ("visibility","status");--> statement-breakpoint
CREATE INDEX "idx_organizations_type" ON "organizations" USING btree ("organization_type");