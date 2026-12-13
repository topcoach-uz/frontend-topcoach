/**
 * SAT Prep shell inside the student workspace (rail + My learning panel):
 * one compact header — the "SAT Prep" title, the page's own actions and the
 * underlined tab bar for Overview / Practice / Mock tests / Review / Library.
 *
 * Pages add their header buttons with <SatxHeaderActions>. The test runner
 * renders without this shell.
 */

import React, { useCallback, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BarChart3, LayoutGrid, Library, Target, Timer, type LucideIcon } from 'lucide-react';
import { useSegmentLens } from 'src/hooks/useSegmentLens';
import { ApplicantMobileTrail } from 'src/pages/student-hub/applicant/ApplicantTopBarContext';
import { SatxHeaderSlot } from './satx/SatxHeader';
import './sat-prep-shell.scss';
import 'src/pages/student-hub/sat-prep/sat-workspace.scss';
import './satx/satx.scss';

const BASE = '/student-hub/sat-prep';

interface Tab {
  key: string;
  to: string;
  label: string;
  Icon: LucideIcon;
}

const TABS: Tab[] = [
  { key: 'overview', to: BASE, label: 'Overview', Icon: LayoutGrid },
  { key: 'practice', to: `${BASE}/practice`, label: 'Practice', Icon: Target },
  { key: 'mock-tests', to: `${BASE}/mock-tests`, label: 'Mock tests', Icon: Timer },
  { key: 'review', to: `${BASE}/review`, label: 'Review', Icon: BarChart3 },
  { key: 'library', to: `${BASE}/library`, label: 'Library', Icon: Library },
];

/** Practice test packs live under Library (no tab of their own). */
function activeTabFor(pathname: string): Tab {
  if (pathname.startsWith(`${BASE}/test-packs`)) return TABS[4];
  return (
    TABS.find((t) => (t.to === BASE ? pathname === BASE || pathname === `${BASE}/` : pathname.startsWith(t.to))) ??
    TABS[0]
  );
}

const SatPrepLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const slotRef = useCallback((el: HTMLDivElement | null) => setSlot(el), []);
  const isRunner = location.pathname.includes('/runner');
  const active = activeTabFor(location.pathname);
  // The underline slides between tabs (spatial consistency); placed instantly on first paint.
  const ink = useSegmentLens<HTMLElement>('[aria-current="page"]', [active.key]);

  if (isRunner) return <>{children}</>;

  return (
    // `sat-ws` keeps the older SAT pages (test packs, coming soon) styled inside this shell.
    <div className="satx sat-ws">
      <ApplicantMobileTrail>SAT Prep · {active.label}</ApplicantMobileTrail>
      <header className="satx-head">
        <div className="satx-head__row">
          <h1 className="satx-head__title">SAT Prep</h1>
          <div className="satx-head__slot" ref={slotRef} />
        </div>
        <div className="satx-tabs__scroller">
          <nav ref={ink.ref} className="satx-tabs" aria-label="SAT prep">
            {TABS.map(({ key, to, label, Icon }) => {
              const on = key === active.key;
              return (
                <Link key={key} to={to} className={`satx-tabs__tab${on ? ' is-active' : ''}`} aria-current={on ? 'page' : undefined}>
                  <Icon size={16} strokeWidth={1.9} aria-hidden />
                  {label}
                </Link>
              );
            })}
            <span className="satx-tabs__ink" style={ink.lensStyle} aria-hidden />
          </nav>
        </div>
      </header>
      <SatxHeaderSlot.Provider value={slot}>
        <div className="satx-body">{children}</div>
      </SatxHeaderSlot.Provider>
    </div>
  );
};

export default SatPrepLayout;
