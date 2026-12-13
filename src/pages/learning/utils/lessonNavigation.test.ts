import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildOpenInBrowserUrl } from './inAppBrowser';
import { lessonPath, readSavedLesson, resolveLessonId, saveLesson } from './lessonNavigation';

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
});

afterEach(() => { vi.unstubAllGlobals(); });

describe('opening a lesson in another browser', () => {
  const lessons = [{ id: '1' }, { id: '2' }, { id: '3', isLocked: true }];

  it('opens the linked lesson even when Chrome has another saved lesson', () => {
    saveLesson('admissions', '1');
    const saved = readSavedLesson('admissions');
    expect(resolveLessonId(lessons, '2', saved, [{ lessonId: '2', isCompleted: true }])).toBe('2');
  });

  it('includes the course and lesson in both the Chrome intent and its fallback', () => {
    const href = new URL(lessonPath('sat', 'lesson-2'), 'https://topcoachuni.com').href;
    expect(buildOpenInBrowserUrl(href, 'android')).toBe(
      'intent://topcoachuni.com/learning/lesson-2?course=sat#Intent;scheme=https;' +
      `package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`,
    );
  });

  it('keeps saved lessons separate for each course and reads older browser history', () => {
    localStorage.setItem('topcoach-selected-lesson-admissions', '2');
    saveLesson('sat', '1');
    expect(readSavedLesson('admissions')).toBe('2');
    expect(readSavedLesson('sat')).toBe('1');
  });

  it('uses an available saved lesson for a missing or invalid link', () => {
    expect(resolveLessonId(lessons, undefined, '2', [])).toBe('2');
    expect(resolveLessonId(lessons, 'deleted', '2', [])).toBe('2');
  });

  it('ignores locked or unavailable lessons and resumes the next incomplete lesson', () => {
    const progress = [{ lessonId: '1', isCompleted: true }];
    expect(resolveLessonId(lessons, '3', 'deleted', progress)).toBe('2');
    expect(resolveLessonId(lessons, undefined, '3', progress)).toBe('2');
    expect(resolveLessonId([lessons[2]], '3', '3', [])).toBeNull();
  });

  it('defaults to the first available lesson after course completion', () => {
    const progress = lessons.map(({ id }) => ({ lessonId: id, isCompleted: true }));
    expect(resolveLessonId(lessons, undefined, null, progress)).toBe('1');
  });
});
