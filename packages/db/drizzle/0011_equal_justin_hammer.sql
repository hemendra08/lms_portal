CREATE TABLE "tenant_membership_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"status" varchar(32) DEFAULT 'PENDING' NOT NULL,
	"message" text,
	"applied_role" varchar(32) DEFAULT 'STUDENT' NOT NULL,
	"reviewed_by_user_id" text,
	"reviewed_at" timestamp with time zone,
	"review_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "is_discoverable" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "membership_policy" varchar(32) DEFAULT 'REQUEST_APPROVAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant_membership_requests" ADD CONSTRAINT "tenant_membership_requests_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_membership_requests" ADD CONSTRAINT "tenant_membership_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_membership_requests" ADD CONSTRAINT "tenant_membership_requests_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_pending_requests_org_user" ON "tenant_membership_requests" USING btree ("organization_id","user_id") WHERE status = 'PENDING';--> statement-breakpoint
CREATE INDEX "idx_membership_requests_org_status" ON "tenant_membership_requests" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "idx_membership_requests_user_status" ON "tenant_membership_requests" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "idx_organizations_discoverable" ON "organizations" USING btree ("is_discoverable","status");--> statement-breakpoint
CREATE INDEX "idx_organizations_name" ON "organizations" USING btree ("name");