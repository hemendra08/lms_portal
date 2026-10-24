CREATE TABLE "courses" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"title" varchar(255) NOT NULL,
	"slug" varchar(128) NOT NULL,
	"description" text,
	"thumbnail_url" text,
	"category" varchar(64) DEFAULT 'OTHER' NOT NULL,
	"status" varchar(32) DEFAULT 'DRAFT' NOT NULL,
	"instructor_membership_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "courses_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_instructor_membership_id_tenant_memberships_id_fk" FOREIGN KEY ("instructor_membership_id") REFERENCES "public"."tenant_memberships"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_courses_id_unique" ON "courses" USING btree ("id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_courses_tenant_slug" ON "courses" USING btree ("tenant_id","slug");--> statement-breakpoint
CREATE INDEX "idx_courses_tenant_status" ON "courses" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "idx_courses_instructor" ON "courses" USING btree ("tenant_id","instructor_membership_id");