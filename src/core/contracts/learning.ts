export type DirectionId =
  | 'occupational-safety'
  | 'fire-safety'
  | 'electrical-safety'
  | 'first-aid'
  | 'civil-defense'
  | 'industrial-safety';

export type LegalUsageMode = 'informational' | 'corporate' | 'regulated';

export type ReviewStatus = 'draft' | 'needs_review' | 'verified' | 'archived';

export type CompletionStatus =
  | 'viewed'
  | 'completed'
  | 'assessment_passed'
  | 'practice_pending'
  | 'verified'
  | 'outdated';

export interface NormativeReference {
  readonly documentId: string;
  readonly title: string;
  readonly documentNumber: string;
  readonly documentDate: string;
  readonly revisionDate: string;
  readonly effectiveFrom: string;
  readonly effectiveTo?: string;
  readonly referencePoint: string;
  readonly officialSourceUrl?: string;
  readonly applicability: string;
  readonly reviewedAt: string;
  readonly reviewedBy: string;
  readonly nextReviewAt: string;
  readonly status: 'active' | 'needs_recheck' | 'archived';
}

export interface Direction {
  readonly id: DirectionId;
  readonly slug: string;
  readonly title: string;
  readonly shortTitle: string;
  readonly worldTitle: string;
  readonly summary: string;
  readonly sceneId: 'industrial' | 'fire' | 'electrical' | 'life' | 'resilience' | 'process';
  readonly accentToken: string;
  readonly order: number;
  readonly isEnabled: boolean;
}

export interface LessonSelfCheck {
  readonly id: string;
  readonly prompt: string;
  readonly options: ReadonlyArray<{ readonly id: string; readonly text: string }>;
  readonly correctOptionId: string;
  readonly explanation: string;
}

export interface LessonComparisonTable {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly columns: readonly string[];
  readonly rows: ReadonlyArray<readonly string[]>;
  readonly footnote?: string;
}

export interface LessonDeepDiveBlock {
  readonly id: string;
  readonly tag: string;
  readonly title: string;
  readonly summary: string;
  readonly paragraphs?: readonly string[];
  readonly bullets?: readonly string[];
  readonly comparisonTable?: LessonComparisonTable;
  readonly legalNote?: string;
  readonly defaultOpen?: boolean;
}

export interface Lesson {
  readonly id: string;
  readonly lessonVersion: string;
  readonly courseId: string;
  readonly moduleId: string;
  readonly slug: string;
  readonly title: string;
  readonly durationMinutes: number;
  readonly learningObjective: string;
  readonly explanation: ReadonlyArray<{
    readonly heading: string;
    readonly paragraphs: readonly string[];
  }>;
  readonly deepDives?: readonly LessonDeepDiveBlock[];
  readonly demonstration: {
    readonly title: string;
    readonly steps: readonly string[];
    readonly visualCaption: string;
  };
  readonly commonMistake: {
    readonly myth: string;
    readonly risk: string;
    readonly correctAction: string;
  };
  readonly practicalCase: {
    readonly situation: string;
    readonly analysis: string;
    readonly takeaway: string;
  };
  readonly organizationScopeNote?: string;
  readonly selfCheck: LessonSelfCheck;
  readonly keyTakeaways: readonly string[];
  readonly normativeRefIds: readonly string[];
  readonly reviewStatus: ReviewStatus;
  readonly updatedAt: string;
}

export interface CourseModule {
  readonly id: string;
  readonly title: string;
  readonly lessonIds: readonly string[];
}

export interface Course {
  readonly id: string;
  readonly courseVersion: string;
  readonly directionId: DirectionId;
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly targetAudience: readonly string[];
  readonly goals: readonly string[];
  readonly durationMinutes: number;
  readonly modules: readonly CourseModule[];
  readonly simulatorIds: readonly string[];
  readonly assessmentId: string;
  readonly requiresPracticalTraining: boolean;
  readonly legalMode: LegalUsageMode;
  readonly normativeRefIds: readonly string[];
  readonly reviewStatus: ReviewStatus;
  readonly updatedAt: string;
}

export type QuestionKind = 'single' | 'multiple' | 'sequence';

export interface AssessmentQuestion {
  readonly id: string;
  readonly questionVersion: string;
  readonly kind: QuestionKind;
  readonly prompt: string;
  readonly isCriticalSafety: boolean;
  readonly allowOptionShuffle: boolean;
  readonly options: ReadonlyArray<{ readonly id: string; readonly text: string }>;
  readonly correctOptionIds: readonly string[];
  readonly explanation: string;
  readonly normativeRefIds: readonly string[];
}

export type AssessmentMode = 'training' | 'exam';

export interface AssessmentSpec {
  readonly id: string;
  readonly assessmentVersion: string;
  readonly courseId: string;
  readonly title: string;
  readonly passingScorePercent: number;
  readonly failOnCriticalError: boolean;
  readonly shuffleQuestions: boolean;
  readonly timeLimitSec?: number;
  readonly questions: readonly AssessmentQuestion[];
}

export interface AssessmentAttempt {
  readonly attemptId: string;
  readonly assessmentId: string;
  readonly assessmentVersion: string;
  readonly courseVersion: string;
  readonly mode: AssessmentMode;
  readonly questionVersions: Readonly<Record<string, string>>;
  readonly answers: Readonly<Record<string, readonly string[]>>;
  readonly scorePercent: number;
  readonly passed: boolean;
  readonly criticalErrorsCount: number;
  readonly completedAt: string;
  readonly verificationKind: 'local_informational' | 'server_verified';
}

export interface LessonProgressRecord {
  readonly lessonId: string;
  readonly lessonVersion: string;
  readonly status: CompletionStatus;
  readonly selfCheckPassed: boolean;
  readonly bookmarked: boolean;
  readonly updatedAt: string;
}
