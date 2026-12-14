/**
 * Full Support for a student who isn't enrolled yet (Figma "Overview · not
 * enrolled"): how to start, what's included, and their other programs.
 *
 * Community enrollment does NOT grant Full Support: it's a separate,
 * admin-managed program. Sales agrees a price, then enables a CLICK payment
 * for the student's account; enrollment follows CLICK's confirmation.
 */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, GraduationCap, ListChecks, Mail, Users } from 'lucide-react';
import { studentProgramsApi, type StudentProgram } from 'src/app/services/studentProgramsApi';
import { useAppDispatch } from 'src/app/store';
import { useCreateFullSupportCheckoutMutation, useGetFullSupportPaymentQuery } from 'src/app/services/fullSupportCheckoutApi';
import { FsShell } from '../my-programs/fsShell';
import { ProgramsEmpty, ProgramsTab, type FsTab } from '../my-programs/fsTabs';
import { Tile } from '../my-programs/fsParts';
import { FULL_SUPPORT_SALES_EMAIL, salesMailto } from './fullSupportSales';

const PROGRAM_URL = 'https://topcoachuni.com/programs';

const STEPS = [
  { title: 'Contact sales', desc: 'From the email on your account.' },
  { title: 'Agree on your plan', desc: 'Scope, mentors and price.' },
  { title: 'Payment is enabled', desc: 'Pay with CLICK; your program appears in My Programs.' },
];

const FEATURES = [
  { Icon: Users, title: 'A dedicated mentor team', desc: 'Applications, essays, research and activities mentors.' },
  { Icon: CalendarDays, title: '1:1 lessons on a schedule', desc: 'Regular sessions with notes you can revisit.' },
  { Icon: ListChecks, title: 'Tasks with feedback', desc: 'Assignments and revisions tracked in one place.' },
  { Icon: GraduationCap, title: 'Community and SAT Prep', desc: 'Included learning alongside your mentorship.' },
];

export function FullSupportPaymentGate({
  programs = [],
  now = Date.now(),
  salesEmail = FULL_SUPPORT_SALES_EMAIL,
  programUrl = PROGRAM_URL,
}: {
  /** The student's other programs (not Full Support). */
  programs?: StudentProgram[];
  now?: number;
  salesEmail?: string;
  programUrl?: string;
}) {
  const [params] = useSearchParams();
  const returned = params.get('fullSupportPayment') === 'returned';
  const { data, isLoading, isError, isFetching, refetch } = useGetFullSupportPaymentQuery(undefined, {
    pollingInterval: returned ? 3000 : 10000,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  });
  const [createCheckout, { isLoading: creating }] = useCreateFullSupportCheckoutMutation();
  const [error, setError] = useState('');
  const state = data?.data;
  const offer = state?.offer;
  // Paid: the program opens as soon as the workspace includes it. Refetch it
  // (never reload the page: if the two ever disagree, a reload would loop).
  const dispatch = useAppDispatch();
  const enrolled = !!state?.enrolled;
  useEffect(() => {
    if (!enrolled) return;
    const refresh = () => dispatch(studentProgramsApi.util.invalidateTags([{ type: 'FullSupportCurriculumProgress', id: 'program-workspace' }]));
    refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => window.clearInterval(timer);
  }, [enrolled, dispatch]);
  const contact = salesMailto(state?.accountEmail, salesEmail);
  const ready = offer?.status === 'authorized' && !state?.enrolled;
  const currentStep = ready ? 2 : 0;
  const tab: FsTab = params.get('tab') === 'programs' ? 'programs' : 'overview';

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
    <FsShell
      title="Full Support"
      trail={`Full Support · ${tab === 'programs' ? 'Programs' : 'Overview'}`}
      tabs={['overview', 'programs']}
      active={tab}
      actions={
        <>
          <a href={programUrl} target="_blank" rel="noreferrer noopener" className="satx-btn satx-btn--outline">
            View Full Support <ArrowRight size={16} aria-hidden />
          </a>
          <a href={contact} className="satx-btn satx-btn--primary">
            <Mail size={16} aria-hidden /> Contact sales
          </a>
        </>
      }
    >
      {tab === 'programs' ? (
        programs.length ? <ProgramsTab programs={programs} now={now} /> : <ProgramsEmpty browse={programUrl} />
      ) : (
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
                  {returned && <p role="status">Waiting for CLICK to confirm your payment. If you cancelled, you can try again.</p>}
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
                    Start with a conversation with sales. Contact the team from the email registered on your account; they’ll discuss your plan and
                    enable payment at an agreed price.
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
                <Tile icon={Icon} />
                <strong>{title}</strong>
                <p>{desc}</p>
              </li>
            ))}
          </ul>

          <div className="fs-bar">
            <h2>My Programs</h2>
            <span className="satx-count">All times in Tashkent (UTC+5)</span>
          </div>
          {programs.length ? <ProgramsTab programs={programs} now={now} /> : <ProgramsEmpty browse={programUrl} />}
        </div>
      )}
    </FsShell>
  );
}
