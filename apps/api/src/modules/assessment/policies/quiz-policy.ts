import type {
  Course,
  CourseEnrollment,
  Quiz,
  QuizAttempt,
  QuizQuestion,
  QuizQuestionOption,
  TenantMembership,
} from '@learnsphere/db';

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

/**
 * Attempt Policies & Server-Side Grading Engine
 */

export function canStartQuizAttempt(
  membership: TenantMembership,
  quiz: Quiz,
  enrollment?: CourseEnrollment | null,
  completedAttemptsCount = 0,
): { allowed: boolean; reason?: string } {
  if (membership.status !== 'ACTIVE') {
    return { allowed: false, reason: 'Membership is inactive or suspended.' };
  }

  const isStaff = ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(membership.role);

  // If not staff, quiz must be published
  if (!isStaff && quiz.status !== 'PUBLISHED') {
    return { allowed: false, reason: 'This quiz is not currently published.' };
  }

  // If associated with a course, learner must have an active or completed enrollment
  if (quiz.courseId && !isStaff) {
    if (!enrollment || (enrollment.status !== 'ACTIVE' && enrollment.status !== 'COMPLETED')) {
      return {
        allowed: false,
        reason: 'You must be actively enrolled in the course to take this quiz.',
      };
    }
  }

  // Enforce max attempts
  if (quiz.maxAttempts && completedAttemptsCount >= quiz.maxAttempts) {
    return {
      allowed: false,
      reason: `Maximum attempt limit of ${quiz.maxAttempts} has been reached.`,
    };
  }

  return { allowed: true };
}

export function canAccessQuizAttempt(
  membership: TenantMembership,
  attempt: QuizAttempt,
  quiz: Quiz,
  course?: Course | null,
): boolean {
  if (membership.status !== 'ACTIVE') return false;

  // The learner who created the attempt
  if (attempt.learnerMembershipId === membership.id) {
    return true;
  }

  // Instructors or Admins who can manage the quiz
  return canManageQuiz(membership, quiz, course);
}

export interface QuestionGradeResult {
  questionId: string;
  pointsEarned: number;
  isCorrect: boolean;
}

export function gradeQuestion(
  question: QuizQuestion,
  options: QuizQuestionOption[],
  selectedOptionIds: string[],
): QuestionGradeResult {
  const correctOptionIds = options.filter((o) => o.isCorrect).map((o) => o.id);

  if (question.questionType === 'SINGLE_CHOICE') {
    const isCorrect =
      selectedOptionIds.length === 1 &&
      correctOptionIds.length === 1 &&
      selectedOptionIds[0] === correctOptionIds[0];

    return {
      questionId: question.id,
      pointsEarned: isCorrect ? question.points : 0,
      isCorrect,
    };
  }

  // MULTIPLE_CHOICE: Must match all correct option IDs and no extra incorrect option IDs
  const isCorrect =
    selectedOptionIds.length === correctOptionIds.length &&
    correctOptionIds.every((id) => selectedOptionIds.includes(id)) &&
    selectedOptionIds.every((id) => correctOptionIds.includes(id));

  return {
    questionId: question.id,
    pointsEarned: isCorrect ? question.points : 0,
    isCorrect,
  };
}

export interface QuizGradeSummary {
  score: number;
  totalPoints: number;
  scorePercentage: number;
  passed: boolean;
  questionResults: QuestionGradeResult[];
}

export function gradeQuizSubmission(
  quiz: Quiz,
  questionsWithOptions: QuestionWithOptions[],
  answersMap: Map<string, string[]>,
): QuizGradeSummary {
  let score = 0;
  let totalPoints = 0;
  const questionResults: QuestionGradeResult[] = [];

  for (const q of questionsWithOptions) {
    totalPoints += q.points;
    const selected = answersMap.get(q.id) || [];
    const result = gradeQuestion(q, q.options, selected);
    score += result.pointsEarned;
    questionResults.push(result);
  }

  const scorePercentage = totalPoints > 0 ? Math.round((score / totalPoints) * 100) : 0;
  const passed = scorePercentage >= quiz.passingScorePercentage;

  return {
    score,
    totalPoints,
    scorePercentage,
    passed,
    questionResults,
  };
}

