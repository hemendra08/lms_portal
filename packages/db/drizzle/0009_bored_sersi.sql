CREATE TABLE "quiz_attempt_answers" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"attempt_id" text NOT NULL,
	"question_id" text NOT NULL,
	"selected_option_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"points_earned" integer DEFAULT 0 NOT NULL,
	"is_correct" boolean DEFAULT false NOT NULL,
	"answered_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quiz_attempt_answers_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "quiz_attempts" (
	"id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"quiz_id" text NOT NULL,
	"learner_membership_id" text NOT NULL,
	"enrollment_id" text,
	"attempt_number" integer DEFAULT 1 NOT NULL,
	"status" varchar(32) DEFAULT 'IN_PROGRESS' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"score" integer DEFAULT 0 NOT NULL,
	"total_points" integer DEFAULT 0 NOT NULL,
	"score_percentage" integer DEFAULT 0 NOT NULL,
	"passed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quiz_attempts_tenant_id_id_pk" PRIMARY KEY("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "quiz_attempt_answers" ADD CONSTRAINT "quiz_attempt_answers_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempt_answers" ADD CONSTRAINT "fk_quiz_attempt_answers_attempt_tenant" FOREIGN KEY ("tenant_id","attempt_id") REFERENCES "public"."quiz_attempts"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempt_answers" ADD CONSTRAINT "fk_quiz_attempt_answers_question_tenant" FOREIGN KEY ("tenant_id","question_id") REFERENCES "public"."quiz_questions"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_tenant_id_organizations_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_learner_membership_id_tenant_memberships_id_fk" FOREIGN KEY ("learner_membership_id") REFERENCES "public"."tenant_memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "fk_quiz_attempts_quiz_tenant" FOREIGN KEY ("tenant_id","quiz_id") REFERENCES "public"."quizzes"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_quiz_attempt_answers_id_unique" ON "quiz_attempt_answers" USING btree ("id");--> statement-breakpoint
CREATE INDEX "idx_quiz_attempt_answers_attempt" ON "quiz_attempt_answers" USING btree ("tenant_id","attempt_id");--> statement-breakpoint
CREATE INDEX "idx_quiz_attempt_answers_question" ON "quiz_attempt_answers" USING btree ("tenant_id","question_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_quiz_attempt_answers_unique" ON "quiz_attempt_answers" USING btree ("tenant_id","attempt_id","question_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_quiz_attempts_id_unique" ON "quiz_attempts" USING btree ("id");--> statement-breakpoint
CREATE INDEX "idx_quiz_attempts_quiz" ON "quiz_attempts" USING btree ("tenant_id","quiz_id");--> statement-breakpoint
CREATE INDEX "idx_quiz_attempts_learner" ON "quiz_attempts" USING btree ("tenant_id","learner_membership_id");--> statement-breakpoint
CREATE INDEX "idx_quiz_attempts_status" ON "quiz_attempts" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_quiz_attempts_unique" ON "quiz_attempts" USING btree ("tenant_id","quiz_id","learner_membership_id","attempt_number");