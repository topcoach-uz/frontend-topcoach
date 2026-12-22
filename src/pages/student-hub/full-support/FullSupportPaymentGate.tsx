/**
 * Full Support for a student who isn't enrolled yet (Figma "Overview · not
 * enrolled"): how to start, what's included, and their other programs.
 *
 * Community enrollment does NOT grant Full Support: it's a separate,
 * admin-managed program. Sales agrees a price, then enables a CLICK payment
 * for the student's account; enrollment follows CLICK's confirmation.
 *
 * Self-contained on purpose: CI renders it alone (no router, no store) in
 * .github/scripts/test-full-support-gate.cjs, so it imports only React,
 * lucide, the checkout API and relative files. The page shell (title, tabs,
 * header actions) lives in my-programs/FullSupportGatePage.tsx.
 */
// Default import kept: the CI render test bundles with the classic JSX runtime.
import React, { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, CalendarDays, GraduationCap, Layers, ListChecks, Mail, Users, type LucideIcon } from 'lucide-react';
import { useCreateFullSupportCheckoutMutation, useGetFullSupportPaymentQuery } from 'src/app/services/fullSupportCheckoutApi';
import { FULL_SUPPORT_SALES_EMAIL, salesMailto } from './fullSupportSales';

export const FULL_SUPPORT_PROGRAM_URL = 'https://topcoachuni.com/programs';

const STEPS = [
  { title: 'Contact sales', desc: 'From the email on your account.' },
  { title: 'Agree on your plan', desc: 'Scope, mentors and price.' },
  { title: 'Payment is enabled', desc: 'You pay through CLICK; your program appears in My Programs.' },
];

const FEATURES: { Icon: LucideIcon; title: string; desc: string }[] = [
  { Icon: Users, title: 'A dedicated mentor team', desc: 'Applications, essays, research and activities mentors.' },
  { Icon: CalendarDays, title: '1:1 lessons on a schedule', desc: 'Regular sessions with notes you can revisit.' },
  { Icon: ListChecks, title: 'Tasks with feedback', desc: 'Assignments and revisions tracked in one place.' },
  { Icon: GraduationCap, title: 'Community and SAT Prep', desc: 'Included learning alongside your mentorship.' },
];

const Tile = ({ Icon, tone = 'brand' }: { Icon: LucideIcon; tone?: 'brand' | 'muted' }) => (
  <span className={`fs-tile fs-tile--${tone} fs-tile--md`} aria-hidden>
    <Icon size={17} strokeWidth={1.9} />
  </span>
);

/** "No programs enrolled yet" row (also used by the Programs tab). */
export function ProgramsEmpty({ browse }: { browse?: string }) {
  return (
    <section className="satx-card fs-empty-row" aria-label="No programs yet">
      <Tile Icon={Layers} tone="muted" />
      <div className="fs-row__main">
        <span className="fs-row__title">No programs enrolled yet</span>
        <span className="fs-row__meta">Your mentoring programs will appear here after enrollment.</span>
      </div>
      {browse && (
        <a className="satx-btn satx-btn--outline satx-btn--sm" href={browse} target="_blank" rel="noopener noreferrer">
          Browse programs <ArrowRight size={14} aria-hidden />
        </a>
      )}
    </section>
  );
}

export function FullSupportPaymentGate({
  programs,
  salesEmail = FULL_SUPPORT_SALES_EMAIL,
  programUrl = FULL_SUPPORT_PROGRAM_URL,
  onEnrolled,
}: {
  /** The student's other programs; an empty state when absent. */
  programs?: ReactNode;
  salesEmail?: string;
  programUrl?: string;
  /** Payment confirmed: called every few seconds until the workspace opens the program. */
  onEnrolled?: () => void;
}) {
  const returned = new URLSearchParams(window.location.search).get('fullSupportPayment') === 'returned';
  const { data, isLoading, isError, isFetching, refetch } = useGetFullSupportPaymentQuery(undefined, {
    pollingInterval: returned ? 3000 : 10000,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  });
  const [createCheckout, { isLoading: creating }] = useCreateFullSupportCheckoutMutation();
  const [error, setError] = useState('');
  const state = data?.data;
  const offer = state?.offer;
  const enrolled = !!state?.enrolled;
  // Paid: the program opens once the workspace includes it. Ask the page to
  // refetch it (never reload: if the two ever disagree, a reload would loop).
  useEffect(() => {
    if (!enrolled || !onEnrolled) return;
    onEnrolled();
    const timer = window.setInterval(onEnrolled, 5000);
    return () => window.clearInterval(timer);
  }, [enrolled, onEnrolled]);
  const contact = salesMailto(state?.accountEmail, salesEmail);
  const ready = offer?.status === 'authorized' && !enrolled;
  const currentStep = ready ? 2 : 0;

  const pay = async () => {
    if (!offer) return;
    setError('');
    try {
      const result = await createCheckout({ offerId: offer.id }).unwrap();
      const url = new URL(result.data.url);
      if (url.origin !== 'https://my.click.uz' || url.pathname !== '/services/pay') throw Error('Invalid checkout');
      window.location.assign(url.toString());
    } catch (e) {
      const msg = (e as { data?: { message?: unknown } })?.data?.message;
      setError(typeof msg === 'string' ? msg : 'Could not open CLICK. Refresh your payment details and try again.');
      void refetch();
    }
  };

  return (
    <div className="satx-page">
      <section className="satx-card fs-hero" aria-labelledby="fs-hero-title">
        <div className="fs-hero__copy">
          <span className="satx-eyebrow fs-hero__eyebrow">Full Support · 1:1 mentorship</span>
          {isLoading ? (
            <>
              <h2 id="fs-hero-title">Work one-on-one with mentors from Stanford, Harvard and MIT.</h2>
              <p role="status">Checking your account…</p>
            </>
          ) : isError ? (
            <div role="alert">
              <h2 id="fs-hero-title">We couldn’t load your payment options.</h2>
              <p>Check your connection and try again.</p>
              <div className="fs-hero__actions">
                <button type="button" className="satx-btn satx-btn--primary" onClick={() => void refetch()}>
                  Try again
                </button>
              </div>
            </div>
          ) : enrolled ? (
            <div role="status">
              <h2 id="fs-hero-title">You’re enrolled in Full Support.</h2>
              <p>We’re opening your program. This usually takes a few seconds.</p>
              <div className="fs-hero__actions">
                <button type="button" className="satx-btn satx-btn--outline" onClick={() => window.location.reload()}>
                  Refresh now
                </button>
              </div>
            </div>
          ) : ready ? (
            <>
              <h2 id="fs-hero-title">Your Full Support payment is ready.</h2>
              <p>Sales has enabled payment for your account at the agreed price.</p>
              <p className="fs-price">
                {new Intl.NumberFormat('en-US').format(offer.amountUzs)} <span>UZS · one-time payment</span>
              </p>
              {returned && <p role="status">Waiting for payment confirmation from CLICK. If you cancelled, you can try again.</p>}
              <div className="fs-hero__actions">
                <button type="button" className="satx-btn satx-btn--primary satx-btn--lg" disabled={creating || isFetching} onClick={() => void pay()}>
                  {creating ? 'Opening CLICK…' : 'Pay with CLICK'}
                </button>
                {returned ? (
                  <button type="button" className="satx-btn satx-btn--outline satx-btn--lg" disabled={isFetching} onClick={() => void refetch()}>
                    Check payment status
                  </button>
                ) : (
                  <a href={contact} className="satx-btn satx-btn--outline satx-btn--lg">
                    Questions about the price?
                  </a>
                )}
              </div>
              <p className="satx-muted">Full Support unlocks after CLICK confirms your payment. Returning to this page alone doesn’t confirm it.</p>
            </>
          ) : (
            <>
              <h2 id="fs-hero-title">Work one-on-one with mentors from Stanford, Harvard and MIT.</h2>
              <p>
                Start with a conversation with sales. Contact the team from the email registered on your account; they’ll discuss your plan and enable
                payment at an agreed price.
              </p>
              <p className="fs-account">
                <Mail size={15} aria-hidden /> Your account: {state?.accountEmail || 'your registered email'}
              </p>
              {offer?.status === 'paid' && <p className="fs-notice-inline">A previous payment was received. Contact sales about your current access.</p>}
              <div className="fs-hero__actions">
                <a href={contact} className="satx-btn satx-btn--primary satx-btn--lg">
                  <Mail size={17} aria-hidden /> Contact sales
                </a>
                <a href={programUrl} target="_blank" rel="noreferrer noopener" className="satx-btn satx-btn--outline satx-btn--lg">
                  View Full Support <ArrowRight size={17} aria-hidden />
                </a>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="fs-error">
              {error}
            </p>
          )}
        </div>
        <aside className="fs-steps" aria-labelledby="fs-steps-title">
          <h3 id="fs-steps-title">How it works</h3>
          <ol>
            {STEPS.map((s, i) => (
              <li key={s.title} className={i === currentStep ? 'is-current' : i < currentStep ? 'is-done' : undefined} aria-current={i === currentStep ? 'step' : undefined}>
                <span className="fs-steps__num" aria-hidden>
                  {i + 1}
                </span>
                <span>
                  <strong>{s.title}</strong>
                  <small>{s.desc}</small>
                </span>
              </li>
            ))}
          </ol>
        </aside>
      </section>

      <ul className="fs-features" aria-label="What Full Support includes">
        {FEATURES.map(({ Icon, title, desc }, i) => (
          <li key={title} className="satx-card" style={{ ['--satx-i' as string]: i + 1 }}>
            <Tile Icon={Icon} />
            <strong>{title}</strong>
            <p>{desc}</p>
          </li>
        ))}
      </ul>

      <div className="fs-bar">
        <h2>My Programs</h2>
        <span className="satx-count">All times in Tashkent (UTC+5)</span>
      </div>
      {programs ?? <ProgramsEmpty browse={programUrl} />}
    </div>
  );
}
