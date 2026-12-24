// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RecommendationLetter } from './RecommendationLetter';
import { takeToken } from './token';

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const opened = {
  studentName: 'Student One',
  teacherName: 'Teacher One',
  subject: 'Physics',
  grades: '10',
  dueDate: '2027-01-10',
  answers: { proudWork: 'Built a telescope' },
  text: 'A finished letter',
  version: 3,
  status: 'with_teacher',
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('teacher letter page', () => {
  it('takes the token and clears it from the address', () => {
    window.history.replaceState(null, '', '/recommendation-letter#secret');
    expect(takeToken()).toBe('secret');
    expect(window.location.href).not.toContain('secret');
    expect(window.location.pathname).toBe('/recommendation-letter');
  });

  it('requires attestation, then submits anonymously', async () => {
    const fetchMock = vi.fn(async (url: string, _init: RequestInit) =>
      reply(url.endsWith('/open') ? opened : { submitted: true }));
    vi.stubGlobal('fetch', fetchMock);
    render(<RecommendationLetter token="secret" />);

    expect(await screen.findByText('Built a telescope')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review and submit' }));
    const submit = screen.getByRole('button', { name: 'Submit final letter' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(submit);

    expect(await screen.findByText('Thank you. Your letter is submitted.')).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
    expect(url).toMatch(/\/api\/recommendation-invitations\/submit$/);
    expect(init.credentials).toBe('omit');
    expect(JSON.parse(String(init.body))).toEqual({
      token: 'secret', version: 3, text: 'A finished letter', attested: true,
    });
  });

  it('shows the closed view for an expired link', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply({}, 410)));
    render(<RecommendationLetter token="old" />);
    expect(await screen.findByText('This link is no longer available')).toBeTruthy();
  });

  it('does not call the API without a token', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<RecommendationLetter token="" />);
    expect(screen.getByText('Open the link from your email')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
