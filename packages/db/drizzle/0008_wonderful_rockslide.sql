CREATE TABLE "quiz_question_options" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"question_id" text NOT NULL,
	"option_text" text NOT NULL,
	"is_correct" boolean DEFAULT false NOT NULL,
	"explanation" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quiz_question_options_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "quiz_questions" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"quiz_id" text NOT NULL,
	"question_text" text NOT NULL,
	"question_type" varchar(32) DEFAULT 'SINGLE_CHOICE' NOT NULL,
	"explanation" text,
	"points" integer DEFAULT 1 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quiz_questions_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "quizzes" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"course_id" text,
	"lesson_id" text,
	"title" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"description" text,
	"instructions" text,
	"status" varchar(32) DEFAULT 'DRAFT' NOT NULL,
	"time_limit_minutes" integer,
	"passing_score_percentage" integer DEFAULT 70 NOT NULL,
	"max_attempts" integer,
	"shuffle_questions" boolean DEFAULT false NOT NULL,
	"show_correct_answers_on_submission" boolean DEFAULT true NOT NULL,
	"author_membership_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quizzes_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "quiz_question_options" ADD CONSTRAINT "quiz_question_options_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_question_options" ADD CONSTRAINT "fk_quiz_options_question_tenant" FOREIGN KEY ("tenant_id","question_id") REFERENCES "public"."quiz_questions"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD CONSTRAINT "quiz_questions_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD CONSTRAINT "fk_quiz_questions_quiz_tenant" FOREIGN KEY ("tenant_id","quiz_id") REFERENCES "public"."quizzes"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_author_membership_id_tenant_memberships_id_fk" FOREIGN KEY ("author_membership_id") REFERENCES "public"."tenant_memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "fk_quizzes_course_tenant" FOREIGN KEY ("tenant_id","course_id") REFERENCES "public"."courses"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "fk_quizzes_lesson_tenant" FOREIGN KEY ("tenant_id","lesson_id") REFERENCES "public"."lessons"("tenant_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_quiz_question_options_id_unique" ON "quiz_question_options" USING btree ("id");--> statement-breakpoint
CREATE INDEX "idx_quiz_question_options_question" ON "quiz_question_options" USING btree ("tenant_id","question_id");--> statement-breakpoint
CREATE INDEX "idx_quiz_question_options_sort" ON "quiz_question_options" USING btree ("tenant_id","question_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_quiz_questions_id_unique" ON "quiz_questions" USING btree ("id");--> statement-breakpoint
CREATE INDEX "idx_quiz_questions_quiz" ON "quiz_questions" USING btree ("tenant_id","quiz_id");--> statement-breakpoint
CREATE INDEX "idx_quiz_questions_sort" ON "quiz_questions" USING btree ("tenant_id","quiz_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_quizzes_id_unique" ON "quizzes" USING btree ("id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_quizzes_tenant_slug" ON "quizzes" USING btree ("tenant_id","slug");--> statement-breakpoint
CREATE INDEX "idx_quizzes_course" ON "quizzes" USING btree ("tenant_id","course_id");--> statement-breakpoint
CREATE INDEX "idx_quizzes_status" ON "quizzes" USING btree ("tenant_id","status");