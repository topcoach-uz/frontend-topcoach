import { describe, expect, it } from 'vitest';
import { init, use as registerCharts } from 'echarts/core';
import { GridComponent } from 'echarts/components';
import { LineChart } from 'echarts/charts';
import { SVGRenderer } from 'echarts/renderers';
import { mockDayLabel, satMockAxis } from './satMockAxis';

registerCharts([GridComponent, LineChart, SVGRenderer]);

const mockTime = (day: number, hour = 10) => new Date(2026, 11, day, hour).toISOString();

function draw(width: number, dates: string[]) {
  const chart = init(null, undefined, { renderer: 'svg', ssr: true, width, height: 244 });
  try {
    chart.setOption({
      animation: false,
      grid: { left: 38, right: 46, top: 34, bottom: 32 },
      xAxis: satMockAxis(dates),
      yAxis: { type: 'value', min: 200, max: 800 },
      series: [{ type: 'line', data: dates.map((date, i) => [date, 650 + i * 10]) }],
    });
    return chart.renderToSVGString();
  } finally {
    chart.dispose();
  }
}

describe('SAT mock history time axis', () => {
  it('accepts epoch timestamps, tooltip strings and ISO dates without leaking raw values', () => {
    const epoch = 1797426000000;
    const label = new Date(epoch).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    expect(mockDayLabel(epoch)).toBe(label);
    expect(mockDayLabel(String(epoch))).toBe(label);
    expect(mockDayLabel(new Date(epoch).toISOString())).toBe(label);
    expect(mockDayLabel('invalid')).toBe('—');
  });

  it.each([260, 520])('renders short dates for simultaneous, same-day and multi-day attempts at %i px', width => {
    for (const hour of [10, 15]) {
      const svg = draw(width, [mockTime(17), mockTime(17, hour)]);
      expect(svg.match(/Dec \d+/g)).toEqual(['Dec 17']);
      expect(svg).not.toMatch(/>\d{13}</);
    }
    const history = draw(width, [mockTime(17), mockTime(21), mockTime(25)]);
    expect(history.match(/Dec \d+/g)).toEqual(['Dec 17', 'Dec 21', 'Dec 25']);
    expect(history).not.toMatch(/>\d{13}</);
  });
});
