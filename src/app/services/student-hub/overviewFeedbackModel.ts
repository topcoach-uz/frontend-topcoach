import type { OverviewFeedbackNotification } from './applicantOverviewApi';

export function normalizeOverviewFeedback(response: unknown): {
  data: OverviewFeedbackNotification[];
  total: number;
} {
  const payload = response as {
    notifications?: unknown;
    data?: unknown;
    total?: unknown;
  } | null;
  const items = Array.isArray(payload?.notifications)
    ? payload.notifications
    : Array.isArray(payload?.data)
      ? payload.data
      : null;
  if (!items) throw new Error('Notification details are unavailable');
  return {
    data: items.filter(
      (item): item is OverviewFeedbackNotification =>
        !!item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.type === 'string' &&
        typeof item.status === 'string' &&
        typeof item.title === 'string',
    ),
    total:
      typeof payload?.total === 'number' && Number.isFinite(payload.total)
        ? payload.total
        : items.length,
  };
}
