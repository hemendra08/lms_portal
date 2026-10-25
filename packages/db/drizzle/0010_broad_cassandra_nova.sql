CREATE TABLE "assignment_submissions" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"assignment_id" text NOT NULL,
	"enrollment_id" text NOT NULL,
	"learner_membership_id" text NOT NULL,
	"attempt_number" integer DEFAULT 1 NOT NULL,
	"submission_text" text,
	"attachment_url" text,
	"attachment_filename" varchar(255),
	"attachment_mime_type" varchar(128),
	"attachment_size_bytes" integer,
	"status" varchar(32) DEFAULT 'SUBMITTED' NOT NULL,
	"grade_points" integer,
	"grade_percentage" integer,
	"passed" boolean,
	"feedback" text,
	"graded_by_membership_id" text,
	"graded_at" timestamp with time zone,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignment_submissions_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "assignments" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"course_id" text NOT NULL,
	"module_id" text,
	"title" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"instructions" text NOT NULL,
	"max_points" integer DEFAULT 100 NOT NULL,
	"passing_points" integer DEFAULT 70 NOT NULL,
	"due_date" timestamp with time zone,
	"allowed_attempts" integer DEFAULT 1 NOT NULL,
	"allow_file_uploads" boolean DEFAULT true NOT NULL,
	"allow_text_submissions" boolean DEFAULT true NOT NULL,
	"max_file_size_mb" integer DEFAULT 15 NOT NULL,
	"allowed_file_types" text[],
	"status" varchar(32) DEFAULT 'DRAFT' NOT NULL,
	"author_membership_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignments_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_learner_membership_id_tenant_memberships_id_fk" FOREIGN KEY ("learner_membership_id") REFERENCES "public"."tenant_memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_graded_by_membership_id_tenant_memberships_id_fk" FOREIGN KEY ("graded_by_membership_id") REFERENCES "public"."tenant_memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "fk_submissions_assignment_tenant" FOREIGN KEY ("tenant_id","assignment_id") REFERENCES "public"."assignments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "fk_submissions_enrollment_tenant" FOREIGN KEY ("tenant_id","enrollment_id") REFERENCES "public"."course_enrollments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_author_membership_id_tenant_memberships_id_fk" FOREIGN KEY ("author_membership_id") REFERENCES "public"."tenant_memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "fk_assignments_course_tenant" FOREIGN KEY ("tenant_id","course_id") REFERENCES "public"."courses"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_assignment_submissions_id_unique" ON "assignment_submissions" USING btree ("id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_submissions_unique_attempt" ON "assignment_submissions" USING btree ("tenant_id","assignment_id","enrollment_id","attempt_number");--> statement-breakpoint
CREATE INDEX "idx_submissions_assignment" ON "assignment_submissions" USING btree ("tenant_id","assignment_id");--> statement-breakpoint
CREATE INDEX "idx_submissions_enrollment" ON "assignment_submissions" USING btree ("tenant_id","enrollment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_assignments_id_unique" ON "assignments" USING btree ("id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_assignments_tenant_slug" ON "assignments" USING btree ("tenant_id","slug");--> statement-breakpoint
CREATE INDEX "idx_assignments_course" ON "assignments" USING btree ("tenant_id","course_id");