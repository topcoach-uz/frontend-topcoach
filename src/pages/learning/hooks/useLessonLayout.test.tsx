// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLessonLayout } from './useLessonLayout';

afterEach(() => vi.unstubAllGlobals());

describe('lesson navigation across rotation', () => {
  it('keeps phone navigation on a wide, short screen and preserves desktop focus mode', () => {
    let width = 1280;
    let height = 800;
    const queries = new Set<EventTarget>();
    vi.stubGlobal('matchMedia', (query: string) => {
      const media = Object.assign(new EventTarget(), { media: query });
      Object.defineProperty(media, 'matches', {
        get: () => query.split(',').some(part => {
          const maxWidth = part.match(/max-width: ([\d.]+)px/);
          const maxHeight = part.match(/max-height: ([\d.]+)px/);
          return (!maxWidth || width <= Number(maxWidth[1]))
            && (!maxHeight || height <= Number(maxHeight[1]))
            && (!part.includes('landscape') || width > height);
        }),
      });
      queries.add(media);
      return media;
    });

    const { result, unmount } = renderHook(useLessonLayout);
    const resize = (w: number, h: number) => act(() => {
      width = w;
      height = h;
      queries.forEach(media => media.dispatchEvent(new Event('change')));
    });
    expect(result.current.compact).toBe(false);
    act(() => result.current.setCollapsed(true));
    resize(390, 844);
    expect(result.current).toMatchObject({ compact: true, shortLandscape: false, drawerOpen: false });
    resize(844, 390);
    expect(result.current).toMatchObject({ compact: true, shortLandscape: true });
    resize(1024, 480);
    expect(result.current.compact).toBe(true);
    act(() => result.current.setDrawerOpen(true));
    resize(1280, 800);
    expect(result.current).toMatchObject({ compact: false, collapsed: true, drawerOpen: false });
    resize(768, 1024);
    expect(result.current).toMatchObject({ compact: true, shortLandscape: false, drawerOpen: false });
    unmount();
  });
});
