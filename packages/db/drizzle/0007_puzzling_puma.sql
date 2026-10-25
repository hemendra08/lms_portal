CREATE TABLE "learning_history" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"enrollment_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"action" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_history_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "course_enrollments" ADD COLUMN "last_accessed_lesson_id" text;--> statement-breakpoint
ALTER TABLE "course_enrollments" ADD COLUMN "last_accessed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "learning_history" ADD CONSTRAINT "learning_history_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_history" ADD CONSTRAINT "fk_learning_history_enrollment_tenant" FOREIGN KEY ("tenant_id","enrollment_id") REFERENCES "public"."course_enrollments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_history" ADD CONSTRAINT "fk_learning_history_lesson_tenant" FOREIGN KEY ("tenant_id","lesson_id") REFERENCES "public"."lessons"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_learning_history_id_unique" ON "learning_history" USING btree ("id");--> statement-breakpoint
CREATE INDEX "idx_learning_history_enrollment" ON "learning_history" USING btree ("tenant_id","enrollment_id");--> statement-breakpoint
CREATE INDEX "idx_learning_history_created" ON "learning_history" USING btree ("tenant_id","created_at");--> statement-breakpoint
ALTER TABLE "course_enrollments" ADD CONSTRAINT "fk_course_enrollments_last_accessed_lesson" FOREIGN KEY ("tenant_id","last_accessed_lesson_id") REFERENCES "public"."lessons"("tenant_id","id") ON DELETE set null ON UPDATE no action;