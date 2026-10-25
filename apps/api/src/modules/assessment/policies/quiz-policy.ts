import type { Course, Quiz, QuizQuestion, QuizQuestionOption, TenantMembership } from '@learnsphere/db';

/**
 * Pure Domain Authorization & Validation Policies for Quizzes
 */

export function canCreateQuiz(membership: TenantMembership): boolean {
  if (membership.status !== 'ACTIVE') return false;
  return ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(membership.role);
}

export function canManageQuiz(
  membership: TenantMembership,
  quiz: Quiz,
  course?: Course | null,
): boolean {
  if (membership.status !== 'ACTIVE') return false;

  // Tenant Owners and Admins have global authority
  if (['OWNER', 'ADMIN'].includes(membership.role)) {
    return true;
  }

  // Instructors can manage quizzes they authored or assigned courses they teach
  if (membership.role === 'INSTRUCTOR') {
    if (quiz.authorMembershipId === membership.id) {
      return true;
    }
    if (course && course.instructorMembershipId === membership.id) {
      return true;
    }
  }

  return false;
}

export function canViewQuizAuthoring(
  membership: TenantMembership,
  quiz: Quiz,
  course?: Course | null,
): boolean {
  return canManageQuiz(membership, quiz, course);
}

export interface QuestionWithOptions extends QuizQuestion {
  options: QuizQuestionOption[];
}

export function validateQuizForPublish(
  _quiz: Quiz,
  questions: QuestionWithOptions[],
): { valid: boolean; reason?: string } {
  if (questions.length === 0) {
    return {
      valid: false,
      reason: 'Quiz must contain at least one question before it can be published.',
    };
  }

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const qNumber = i + 1;

    if (!q.questionText || !q.questionText.trim()) {
      return {
        valid: false,
        reason: `Question ${qNumber} must have question text.`,
      };
    }

    if (q.points < 1) {
      return {
        valid: false,
        reason: `Question ${qNumber} must have at least 1 point value.`,
      };
    }

    if (!q.options || q.options.length < 2) {
      return {
        valid: false,
        reason: `Question ${qNumber} must have at least 2 answer options.`,
      };
    }

    const correctOptions = q.options.filter((opt) => opt.isCorrect);
    if (correctOptions.length === 0) {
      return {
        valid: false,
        reason: `Question ${qNumber} must have at least one correct answer marked.`,
      };
    }

    if (q.questionType === 'SINGLE_CHOICE' && correctOptions.length > 1) {
      return {
        valid: false,
        reason: `Single-choice Question ${qNumber} cannot have multiple correct answers.`,
      };
    }
  }

  return { valid: true };
}
