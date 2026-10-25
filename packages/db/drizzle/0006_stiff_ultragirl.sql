CREATE TABLE "lesson_progress" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"enrollment_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"completed" boolean DEFAULT true NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_progress_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "fk_lesson_progress_enrollment_tenant" FOREIGN KEY ("tenant_id","enrollment_id") REFERENCES "public"."course_enrollments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "fk_lesson_progress_lesson_tenant" FOREIGN KEY ("tenant_id","lesson_id") REFERENCES "public"."lessons"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_lesson_progress_id_unique" ON "lesson_progress" USING btree ("id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_lesson_progress_unique" ON "lesson_progress" USING btree ("tenant_id","enrollment_id","lesson_id");--> statement-breakpoint
CREATE INDEX "idx_lesson_progress_enrollment" ON "lesson_progress" USING btree ("tenant_id","enrollment_id");--> statement-breakpoint
CREATE INDEX "idx_lesson_progress_lesson" ON "lesson_progress" USING btree ("tenant_id","lesson_id");