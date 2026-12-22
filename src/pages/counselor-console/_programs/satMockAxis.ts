const shortDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const dayWithYear = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: '2-digit' });

// ECharts passes milliseconds to time-axis formatters. Tooltip headings may
// instead contain an ISO date or the same milliseconds encoded as a string.
export function mockDayLabel(value: number | string) {
  const date = new Date(typeof value === 'string' && /^\d{13}$/.test(value) ? Number(value) : value);
  return Number.isFinite(date.getTime()) ? shortDay.format(date) : '—';
}

export function satMockAxis(completedAt: string[]) {
  // Keep every attempt at its true time, but only label days with mocks.
  // Otherwise the time scale pads a lone timestamp with unrelated dates.
  const times = completedAt.map(value => Date.parse(value)).filter(Number.isFinite).sort((a, b) => a - b);
  const days = new Map<string, number>();
  for (const time of times) {
    const day = new Date(time).toDateString();
    if (!days.has(day)) days.set(day, time);
  }
  const ticks = Array.from(days.values());
  if (ticks.length === 1) ticks[0] = (times[0] + times[times.length - 1]) / 2;
  const spansYears = ticks.length > 1 && new Date(ticks[0]).getFullYear() !== new Date(ticks[ticks.length - 1]).getFullYear();
  return {
    type: 'time' as const,
    axisTick: { customValues: ticks },
    axisLabel: {
      customValues: ticks,
      formatter: spansYears ? dayWithYear.format : mockDayLabel,
      hideOverlap: true,
    },
  };
}
