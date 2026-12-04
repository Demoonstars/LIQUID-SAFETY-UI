import {
  BRIEFINGS_NORMATIVE_REFERENCES,
  OT_BRIEFINGS_ASSESSMENT,
  OT_BRIEFINGS_COURSE,
  OT_BRIEFINGS_LESSONS,
} from '../../content/occupational-safety/briefingsData';
import {
  DIRECTIONS,
  NORMATIVE_REFERENCES,
  OT_DEMO_ASSESSMENT,
  OT_DEMO_COURSE,
  OT_DEMO_LESSON,
  OT_DEMO_SCENARIO,
} from '../../content/occupational-safety/demoData';
import type {
  AssessmentSpec,
  Course,
  Direction,
  Lesson,
  NormativeReference,
} from '@/core/contracts/learning';
import type { ScenarioSpec } from '@/core/contracts/scenario';

const INDUSTRIAL_SAFETY_DIRECTION: Direction = {
  id: 'industrial-safety',
  slug: 'industrial-safety',
  title: 'Промышленная безопасность',
  shortTitle: 'Промбезопасность',
  worldTitle: '06 · ПРОМБЕЗОПАСНОСТЬ',
  summary:
    'Безопасная эксплуатация опасных производственных объектов, контроль технологических рисков, требования 116-ФЗ и действия персонала при инцидентах.',
  sceneId: 'process',
  accentToken: 'var(--world-process)',
  order: 6,
  isEnabled: false,
};

const ALL_NORMATIVE_REFERENCES: Readonly<Record<string, NormativeReference>> = {
  ...NORMATIVE_REFERENCES,
  ...BRIEFINGS_NORMATIVE_REFERENCES,
};

export const ALL_DIRECTIONS: readonly Direction[] = DIRECTIONS.some(
  (d) => d.id === 'industrial-safety',
)
  ? DIRECTIONS
  : [...DIRECTIONS, INDUSTRIAL_SAFETY_DIRECTION];

export const ALL_COURSES: readonly Course[] = [OT_DEMO_COURSE, OT_BRIEFINGS_COURSE];
export const ALL_LESSONS: readonly Lesson[] = [OT_DEMO_LESSON, ...OT_BRIEFINGS_LESSONS];
export const ALL_SCENARIOS: readonly ScenarioSpec[] = [OT_DEMO_SCENARIO];
export const ALL_ASSESSMENTS: readonly AssessmentSpec[] = [
  OT_DEMO_ASSESSMENT,
  OT_BRIEFINGS_ASSESSMENT,
];

export function getDirectionBySlug(slug: string): Direction | undefined {
  return ALL_DIRECTIONS.find((d) => d.slug === slug);
}

export function getCoursesByDirection(directionId: Direction['id']): readonly Course[] {
  return ALL_COURSES.filter((c) => c.directionId === directionId);
}

export function getCourseBySlug(slug: string): Course | undefined {
  return ALL_COURSES.find((c) => c.slug === slug);
}

export function getLessonById(id: string): Lesson | undefined {
  return ALL_LESSONS.find((l) => l.id === id);
}

export function getLessonBySlugs(
  courseSlug: string,
  lessonSlug: string,
): {
  readonly course: Course;
  readonly lesson: Lesson;
} | null {
  const course = getCourseBySlug(courseSlug);
  if (!course) return null;
  const lesson = ALL_LESSONS.find((l) => l.courseId === course.id && l.slug === lessonSlug);
  if (!lesson) return null;
  return { course, lesson };
}

export function getScenarioById(id: string): ScenarioSpec | undefined {
  return ALL_SCENARIOS.find((s) => s.id === id);
}

export function getAssessmentById(id: string): AssessmentSpec | undefined {
  return ALL_ASSESSMENTS.find((a) => a.id === id);
}

export function getNormativeRefs(ids: readonly string[]): readonly NormativeReference[] {
  return ids
    .map((id) => ALL_NORMATIVE_REFERENCES[id])
    .filter((ref): ref is NormativeReference => ref !== undefined);
}
