CREATE TABLE "content_resources" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"course_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"title" varchar(255) NOT NULL,
	"resource_type" varchar(32) NOT NULL,
	"url" text NOT NULL,
	"file_size_bytes" integer,
	"mime_type" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_resources_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "document_url" text;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "estimated_duration_minutes" integer;--> statement-breakpoint
ALTER TABLE "content_resources" ADD CONSTRAINT "content_resources_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_resources" ADD CONSTRAINT "fk_resources_lesson_tenant" FOREIGN KEY ("tenant_id","lesson_id") REFERENCES "public"."lessons"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_resources" ADD CONSTRAINT "fk_resources_course_tenant" FOREIGN KEY ("tenant_id","course_id") REFERENCES "public"."courses"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_resources_id_unique" ON "content_resources" USING btree ("id");--> statement-breakpoint
CREATE INDEX "idx_resources_lesson" ON "content_resources" USING btree ("tenant_id","lesson_id");--> statement-breakpoint
CREATE INDEX "idx_resources_course" ON "content_resources" USING btree ("tenant_id","course_id");