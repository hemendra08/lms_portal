CREATE TABLE "course_modules" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"course_id" text NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_modules_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"course_id" text NOT NULL,
	"module_id" text NOT NULL,
	"title" varchar(255) NOT NULL,
	"content_type" varchar(32) DEFAULT 'MARKDOWN' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"video_url" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"status" varchar(32) DEFAULT 'DRAFT' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lessons_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "course_modules" ADD CONSTRAINT "course_modules_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_modules" ADD CONSTRAINT "fk_course_modules_course_tenant" FOREIGN KEY ("tenant_id","course_id") REFERENCES "public"."courses"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "fk_lessons_module_tenant" FOREIGN KEY ("tenant_id","module_id") REFERENCES "public"."course_modules"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "fk_lessons_course_tenant" FOREIGN KEY ("tenant_id","course_id") REFERENCES "public"."courses"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_course_modules_id_unique" ON "course_modules" USING btree ("id");--> statement-breakpoint
CREATE INDEX "idx_course_modules_sort" ON "course_modules" USING btree ("tenant_id","course_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_lessons_id_unique" ON "lessons" USING btree ("id");--> statement-breakpoint
CREATE INDEX "idx_lessons_module_sort" ON "lessons" USING btree ("tenant_id","module_id","sort_order");--> statement-breakpoint
CREATE INDEX "idx_lessons_course" ON "lessons" USING btree ("tenant_id","course_id");