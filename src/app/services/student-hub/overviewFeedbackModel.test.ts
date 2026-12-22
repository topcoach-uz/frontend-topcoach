import { describe, expect, it } from 'vitest';
import { normalizeOverviewFeedback } from './overviewFeedbackModel';

describe('overview notification response compatibility', () => {
  const notice = {
    id: 'feedback',
    type: 'essay_feedback',
    status: 'unread',
    title: 'Feedback ready',
  };
  it('reads the real notifications response and the older paginated shape', () => {
    expect(
      normalizeOverviewFeedback({
        notifications: [notice],
        total: 1,
        unreadCount: 1,
      }),
    ).toEqual({ data: [notice], total: 1 });
    expect(normalizeOverviewFeedback({ data: [notice], total: 1 })).toEqual({
      data: [notice],
      total: 1,
    });
  });
  it('does not turn an unavailable response into an empty inbox', () => {
    expect(() => normalizeOverviewFeedback(null)).toThrow();
    expect(() => normalizeOverviewFeedback({})).toThrow();
    expect(normalizeOverviewFeedback({ notifications: [], total: 0 })).toEqual({
      data: [],
      total: 0,
    });
  });
});
