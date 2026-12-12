import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Check, Layers, Mail } from "lucide-react";
import {
  useCreateFullSupportCheckoutMutation,
  useGetFullSupportPaymentQuery,
} from "src/app/services/fullSupportCheckoutApi";
import { FULL_SUPPORT_SALES_EMAIL, salesMailto } from "./fullSupportSales";
import "./fullSupportGate.scss";


const INCLUDES = [
  "Weekly strategy and accountability",
  "Essay, profile, and SAT support",
  "Built around your goals and timeline",
];

const STEPS = [
  { title: "Contact sales", desc: "From the email on your account." },
  { title: "Agree on your plan", desc: "Scope, mentors and price." },
  { title: "Payment is enabled", desc: "Your program appears in My Programs." },
];

/** Breadcrumb, eyebrow, title and one line of copy: the head of every Full Support page. */
export function FsxPageHead({ page, title, subtitle }: { page: string; title: ReactNode; subtitle?: ReactNode }) {
  return (
    <>
      <nav className="fsx-crumbs" aria-label="Breadcrumb">
        <span>Full Support</span>
        <span aria-hidden>/</span>
        <span aria-current="page">{page}</span>
      </nav>
      <header className="fsx-head">
        <p className="fsx-eyebrow">Full Support · Mentorship</p>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </header>
    </>
  );
}

/** "My Programs" heading with the time-zone note. */
export function FsxProgramsHead({ title = "My Programs" }: { title?: string }) {
  return (
    <div className="fsx-section-head">
      <h2>{title}</h2>
      <p>All times in Tashkent (UTC+5)</p>
    </div>
  );
}

export function FsxProgramsEmpty() {
  return (
    <section className="fsx-empty" aria-labelledby="fsx-empty-title">
      <span className="fsx-empty__icon" aria-hidden>
        <Layers size={23} strokeWidth={1.75} absoluteStrokeWidth />
      </span>
      <h3 id="fsx-empty-title">No programs enrolled yet</h3>
      <p>Your mentoring programs will appear here after enrollment.</p>
    </section>
  );
}

export function FullSupportPaymentGate({
  salesEmail = FULL_SUPPORT_SALES_EMAIL,
  programUrl = "https://topcoachuni.com/programs",
  programs,
}: {
  salesEmail?: string;
  programUrl?: string;
  /** Programs the student already has (other than Full Support); empty state when absent. */
  programs?: ReactNode;
}) {
  const returned =
    new URLSearchParams(window.location.search).get("fullSupportPayment") === "returned";
  const { data, isLoading, isError, isFetching, refetch } = useGetFullSupportPaymentQuery(undefined, {
    pollingInterval: returned ? 3000 : 10000,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  });
  const [createCheckout, { isLoading: creating }] = useCreateFullSupportCheckoutMutation();
  const [error, setError] = useState("");
  const state = data?.data;
  const offer = state?.offer;
  useEffect(() => {
    if (state?.enrolled) window.location.reload();
  }, [state?.enrolled]);
  const contact = salesMailto(state?.accountEmail, salesEmail);
  const pay = async () => {
    if (!offer) return;
    setError("");
    try {
      const result = await createCheckout({ offerId: offer.id }).unwrap();
      const url = new URL(result.data.url);
      if (url.origin !== "https://my.click.uz" || url.pathname !== "/services/pay")
        throw Error("Invalid checkout");
      window.location.assign(url.toString());
    } catch (e) {
      const message = (e as { data?: { message?: unknown } })?.data?.message;
      setError(
        typeof message === "string" ? message : "Could not open CLICK. Refresh your payment details and try again.",
      );
      void refetch();
    }
  };
  const ready = offer?.status === "authorized" && !state?.enrolled;
  // Step 1 is current until sales enables payment; then step 3 is.
  const currentStep = ready ? 2 : 0;

  return (
    <div className="fsx">
      <FsxPageHead
        page="Overview"
        title={ready ? "Your Full Support payment is ready." : "Start with a conversation with sales."}
        subtitle={
          ready
            ? "Sales has enabled payment for your account at the agreed price."
            : "The team will discuss your plan and enable payment at an agreed price."
        }
      />

      <section className="fsx-hero" aria-labelledby="fsx-hero-title">
        <div className="fsx-hero__copy">
          {isLoading ? (
            <>
              <h2 id="fsx-hero-title">1:1 sessions with top mentors</h2>
              <p role="status">Checking your account…</p>
            </>
          ) : isError ? (
            <div role="alert" className="fsx-hero__state">
              <h2 id="fsx-hero-title">We couldn’t load your payment options.</h2>
              <div className="fsx-actions">
                <button type="button" className="fsx-btn fsx-btn--primary" onClick={() => void refetch()}>
                  Try again
                </button>
              </div>
            </div>
          ) : ready ? (
            <>
              <h2 id="fsx-hero-title">Full Support · one-time payment</h2>
              <p className="fsx-price">
                {new Intl.NumberFormat("en-US").format(offer.amountUzs)} <span>UZS</span>
              </p>
              {returned && (
                <p role="status">Waiting for payment confirmation from CLICK. If you cancelled, you can try again.</p>
              )}
              <div className="fsx-actions">
                <button
                  type="button"
                  className="fsx-btn fsx-btn--primary"
                  disabled={creating || isFetching}
                  onClick={() => void pay()}
                >
                  {creating ? "Opening CLICK…" : "Pay with CLICK"}
                </button>
                {returned ? (
                  <button
                    type="button"
                    className="fsx-btn fsx-btn--secondary"
                    disabled={isFetching}
                    onClick={() => void refetch()}
                  >
                    Check payment status
                  </button>
                ) : (
                  <a href={contact} className="fsx-btn fsx-btn--secondary">
                    Questions about the price?
                  </a>
                )}
              </div>
              <p className="fsx-note">
                Full Support unlocks after CLICK confirms your payment. Returning to this page alone does not confirm
                payment.
              </p>
            </>
          ) : (
            <>
              <h2 id="fsx-hero-title">1:1 sessions with top mentors</h2>
              <p>
                Contact sales using the email registered on your account. Work one-on-one with mentors from Stanford,
                Harvard, MIT and other world-leading universities.
              </p>
              <p className="fsx-account">
                <Mail size={16} strokeWidth={1.75} absoluteStrokeWidth aria-hidden />
                <span>
                  Your account: {state?.accountEmail || "your registered email"}
                </span>
              </p>
              {offer?.status === "paid" && (
                <p className="fsx-note">A previous payment was received. Contact sales about your current access.</p>
              )}
              <div className="fsx-actions">
                <a href={contact} className="fsx-btn fsx-btn--primary">
                  <Mail size={18} strokeWidth={1.75} absoluteStrokeWidth aria-hidden />
                  Contact sales
                </a>
                <a href={programUrl} target="_blank" rel="noreferrer noopener" className="fsx-btn fsx-btn--secondary">
                  View Full Support
                  <ArrowRight size={18} strokeWidth={1.75} absoluteStrokeWidth aria-hidden />
                </a>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="fsx-error">
              {error}
            </p>
          )}
        </div>

        <aside className="fsx-steps" aria-labelledby="fsx-steps-title">
          <h3 id="fsx-steps-title">How it works</h3>
          <ol>
            {STEPS.map((step, i) => (
              <li key={step.title} className={i === currentStep ? "is-current" : undefined}
                aria-current={i === currentStep ? "step" : undefined}>
                <span className="fsx-steps__num" aria-hidden>
                  {i + 1}
                </span>
                <span>
                  <strong>{step.title}</strong>
                  <small>{step.desc}</small>
                </span>
              </li>
            ))}
          </ol>
        </aside>
      </section>

      <section className="fsx-includes" aria-labelledby="fsx-includes-title">
        <h2 id="fsx-includes-title">Includes</h2>
        <ul>
          {INCLUDES.map((item) => (
            <li key={item}>
              <Check size={14} strokeWidth={2.2} absoluteStrokeWidth aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </section>

      <FsxProgramsHead />
      {programs ?? <FsxProgramsEmpty />}
    </div>
  );
}
