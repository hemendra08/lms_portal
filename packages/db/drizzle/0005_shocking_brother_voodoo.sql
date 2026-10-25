CREATE TABLE "course_enrollments" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"course_id" text NOT NULL,
	"learner_membership_id" text NOT NULL,
	"status" varchar(32) DEFAULT 'ACTIVE' NOT NULL,
	"enrollment_type" varchar(32) DEFAULT 'SELF' NOT NULL,
	"assigned_by_membership_id" text,
	"enrolled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"dropped_at" timestamp with time zone,
	"dropped_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_enrollments_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "enrollment_history" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"enrollment_id" text NOT NULL,
	"from_status" varchar(32),
	"to_status" varchar(32) NOT NULL,
	"reason" text,
	"actor_membership_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enrollment_history_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "capacity" integer;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "prerequisite_course_id" text;--> statement-breakpoint
ALTER TABLE "course_enrollments" ADD CONSTRAINT "course_enrollments_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_enrollments" ADD CONSTRAINT "course_enrollments_learner_membership_id_tenant_memberships_id_fk" FOREIGN KEY ("learner_membership_id") REFERENCES "public"."tenant_memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_enrollments" ADD CONSTRAINT "course_enrollments_assigned_by_membership_id_tenant_memberships_id_fk" FOREIGN KEY ("assigned_by_membership_id") REFERENCES "public"."tenant_memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_enrollments" ADD CONSTRAINT "fk_course_enrollments_course_tenant" FOREIGN KEY ("tenant_id","course_id") REFERENCES "public"."courses"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollment_history" ADD CONSTRAINT "enrollment_history_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollment_history" ADD CONSTRAINT "enrollment_history_actor_membership_id_tenant_memberships_id_fk" FOREIGN KEY ("actor_membership_id") REFERENCES "public"."tenant_memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollment_history" ADD CONSTRAINT "fk_enrollment_history_enrollment_tenant" FOREIGN KEY ("tenant_id","enrollment_id") REFERENCES "public"."course_enrollments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_course_enrollments_id_unique" ON "course_enrollments" USING btree ("id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_course_enrollments_unique" ON "course_enrollments" USING btree ("tenant_id","course_id","learner_membership_id");--> statement-breakpoint
CREATE INDEX "idx_course_enrollments_course" ON "course_enrollments" USING btree ("tenant_id","course_id");--> statement-breakpoint
CREATE INDEX "idx_course_enrollments_learner" ON "course_enrollments" USING btree ("tenant_id","learner_membership_id");--> statement-breakpoint
CREATE INDEX "idx_course_enrollments_status" ON "course_enrollments" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_enrollment_history_id_unique" ON "enrollment_history" USING btree ("id");--> statement-breakpoint
CREATE INDEX "idx_enrollment_history_enrollment" ON "enrollment_history" USING btree ("tenant_id","enrollment_id");--> statement-breakpoint
CREATE INDEX "idx_enrollment_history_created" ON "enrollment_history" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_courses_prerequisite" ON "courses" USING btree ("tenant_id","prerequisite_course_id");