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

export const ALL_DIRECTIONS: readonly Direction[] = DIRECTIONS;
export const ALL_COURSES: readonly Course[] = [OT_DEMO_COURSE];
export const ALL_LESSONS: readonly Lesson[] = [OT_DEMO_LESSON];
export const ALL_SCENARIOS: readonly ScenarioSpec[] = [OT_DEMO_SCENARIO];
export const ALL_ASSESSMENTS: readonly AssessmentSpec[] = [OT_DEMO_ASSESSMENT];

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

export function getLessonBySlugs(courseSlug: string, lessonSlug: string): {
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
    .map((id) => NORMATIVE_REFERENCES[id])
    .filter((ref): ref is NormativeReference => ref !== undefined);
}
