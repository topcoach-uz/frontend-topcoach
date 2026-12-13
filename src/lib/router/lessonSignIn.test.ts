import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import authReducer, { logout } from 'src/app/slices/authSlice';
import { rememberGoogleLesson, signInForLesson, takeGoogleLesson } from './lessonSignIn';

vi.mock('src/app/api', () => ({ api: {} }));
vi.mock('src/app/services/users', () => ({
  authApi: { endpoints: { getMe: { matchFulfilled: () => false } } },
}));
vi.mock('antd', () => ({ message: {} }));
vi.mock('src/constants/storage', () => ({
  ACCESS_TOKEN: 'access',
  REFRESH_TOKEN: 'refresh',
  access_token: null,
  refresh_token: null,
}));

beforeEach(() => {
  for (const name of ['localStorage', 'sessionStorage']) {
    const store = new Map<string, string>();
    vi.stubGlobal(name, {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
  }
});
afterEach(() => { vi.unstubAllGlobals(); });

const origin = 'https://topcoach.test';
const lesson = '/learning/5eeab754-97a9-4adc-9ba2-310b0da58236?course=admissions';

describe('lesson sign-in', () => {
  it.each([
    lesson,
    '/learning?course=sat',
    '/learning/2?course=sat&from=phone#video',
    '/programs/admissions/learning',
    '/programs/admissions/learning/2',
  ])('preserves %s through sign-in and one Google callback', path => {
    const login = new URL(signInForLesson(path), origin);
    expect(login.pathname).toBe('/auth/signin');
    const redirect = login.searchParams.get('redirect');
    expect(redirect).toBe(path);
    rememberGoogleLesson(redirect);
    expect(localStorage.getItem('redirectAfterLogin')).toBeNull();
    expect(takeGoogleLesson()).toBe(path);
    expect(takeGoogleLesson()).toBeNull();
  });

  it.each([
    '//other.example/learning/2',
    'https://other.example/learning/2',
    '/auth/signin',
    '/learning/../auth/signin',
    '/learning-invalid',
    '/student-hub',
  ])('rejects %s and clears any previous Google lesson', path => {
    expect(signInForLesson(path)).toBe('/auth/signin');
    rememberGoogleLesson(lesson);
    rememberGoogleLesson(path);
    expect(takeGoogleLesson()).toBeNull();
  });

  it('clears an abandoned lesson when starting an unrelated Google sign-in', () => {
    rememberGoogleLesson(lesson);
    rememberGoogleLesson(null);
    expect(takeGoogleLesson()).toBeNull();
  });

  it.each([
    [lesson, logout('expired'), signInForLesson(lesson)],
    [lesson, logout(), '/auth/signin'],
    ['/student-hub', logout('expired'), '/auth/signin'],
  ] as const)('only returns to a lesson when its session expired (%s, %o)', (path, action, expected) => {
    const { pathname, search, hash } = new URL(path, origin);
    const target = { pathname, search, hash, href: path };
    vi.stubGlobal('window', { location: target });
    localStorage.setItem('redirectAfterLogin', '/old');
    const next = authReducer({ isAuthenticated: true }, action);
    expect(next.isAuthenticated).toBe(false);
    expect(target.href).toBe(expected);
    expect(localStorage.getItem('redirectAfterLogin')).toBeNull();
  });
});
