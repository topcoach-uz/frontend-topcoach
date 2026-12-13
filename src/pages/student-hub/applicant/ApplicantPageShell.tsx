import type { ReactNode } from "react";
import "./applicantPages.scss";
import { Breadcrumb } from "./Breadcrumb";

/**
 * The student page shell: page trail, title row and content.
 *
 * - `breadcrumb`: the trail (same children as <Breadcrumb>); rendered above the title.
 * - `eyebrow`: a short label above the title (e.g. "Week 3 of 8").
 * - `titleAddon`: next to the title (e.g. a StatusPill).
 * - `meta`: right side of the heading (e.g. a ProgressBar), before `actions`.
 * Without these props the markup is exactly what it always was.
 */
export function ApplicantPage({
  title,
  subtitle,
  actions,
  eyebrow,
  breadcrumb,
  titleAddon,
  meta,
  children,
  className,
}: {
  className?: string;
  title?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  breadcrumb?: ReactNode;
  titleAddon?: ReactNode;
  meta?: ReactNode;
  children: ReactNode;
}) {
  const hasHeading = Boolean(title || subtitle || actions || eyebrow || meta || titleAddon);
  return (
    <section
      className={["applicant-page", className].filter(Boolean).join(" ")}
    >
      {breadcrumb && <Breadcrumb>{breadcrumb}</Breadcrumb>}
      {hasHeading && (
        <header className="applicant-page__heading">
          <div>
            {eyebrow && <span className="applicant-page__eyebrow">{eyebrow}</span>}
            {titleAddon ? (
              <div className="applicant-page__title-row">
                {title && <h1>{title}</h1>}
                {titleAddon}
              </div>
            ) : (
              title && <h1>{title}</h1>
            )}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {meta && <div className="applicant-page__meta">{meta}</div>}
          {actions && <div className="applicant-page__actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
