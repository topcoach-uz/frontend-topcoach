import type { CourseEnrollmentDto, LessonProgressDto } from 'src/app/services/courses';

type Course = NonNullable<CourseEnrollmentDto['courseName']>;
type Lesson = { id: string; isLocked?: boolean };

export const lessonPath = (course: Course, id: string) =>
  `/learning/${encodeURIComponent(id)}?course=${course}`;

/** Only resolve links and browser history against this student's course. */
export function resolveLessonId(
  lessons: readonly Lesson[],
  requestedId: string | undefined,
  savedId: string | null,
  progress: readonly Pick<LessonProgressDto, 'lessonId' | 'isCompleted'>[],
): string | null {
  const available = lessons.filter(lesson => !lesson.isLocked);
  for (const id of [requestedId, savedId]) {
    if (id && available.some(lesson => String(lesson.id) === id)) return id;
  }
  const completed = new Set(progress.filter(p => p.isCompleted).map(p => String(p.lessonId)));
  const fallback = available.find(lesson => !completed.has(String(lesson.id))) ?? available[0];
  return fallback ? String(fallback.id) : null;
}

export function readSavedLesson(course: Course): string | null {
  const saved = localStorage.getItem(`topcoach-last-viewed-lesson-${course}`);
  if (saved) {
    try {
      const id = JSON.parse(saved)?.id;
      if (id != null) return String(id);
    } catch {
      // Older clients also stored the plain ID separately.
    }
  }
  return localStorage.getItem(`topcoach-selected-lesson-${course}`);
}

export function saveLesson(course: Course, id: string) {
  localStorage.setItem(`topcoach-selected-lesson-${course}`, id);
  localStorage.setItem(`topcoach-last-viewed-lesson-${course}`, JSON.stringify({ id, ts: Date.now() }));
}
