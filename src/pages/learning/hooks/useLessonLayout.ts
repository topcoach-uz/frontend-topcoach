import { useLayoutEffect, useState } from 'react';

// A phone can be wider than a small tablet after rotation. Keep the same
// player mounted, and let only the surrounding navigation change layout.
const COMPACT = '(max-width: 991.98px), (max-height: 500px)';
const SHORT_LANDSCAPE = '(max-height: 500px) and (orientation: landscape)';

function useMatches(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useLayoutEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

export function useLessonLayout() {
  const compact = useMatches(COMPACT);
  const shortLandscape = useMatches(SHORT_LANDSCAPE);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useLayoutEffect(() => {
    if (!compact) setDrawerOpen(false);
  }, [compact]);

  return { compact, shortLandscape, drawerOpen, setDrawerOpen, collapsed, setCollapsed };
}
