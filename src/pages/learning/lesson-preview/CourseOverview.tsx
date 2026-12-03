import type { ReactNode } from 'react';
import styles from 'src/pages/student-hub/community/communityHubMock.module.scss';

export interface CourseOverviewData {
  /** Four short facts: a value and what it counts. */
  glance: { value: string; label: string }[];
  /** How a student moves through the course, in three steps. */
  steps: { title: string; text: string }[];
  /** Features of the course. */
  included: { icon: ReactNode; title: string; text: string }[];
  /** Plain facts: format, access, scoring… */
  details: { term: string; value: string }[];
  /** Optional small print under the details. */
  note?: string;
}

/**
 * Course overview shared by the SAT and IELTS previews: what the course is
 * and how it works, not its lesson-by-lesson content. Same sections, same
 * order on both pages.
 */
export function CourseOverview({
  labels,
  data,
}: {
  labels: { glance: string; steps: string; included: string; details: string };
  data: CourseOverviewData;
}) {
  return (
    <div className="lp-overview">
      <section aria-label={labels.glance} className="lp-glance">
        {data.glance.map((item) => (
          <div key={item.label} className="lp-glance__item">
            <span className="lp-glance__value">{item.value}</span>
            <span className="lp-glance__label">{item.label}</span>
          </div>
        ))}
      </section>

      <section className="lp-section">
        <div className="lp-section__head">
          <h2 className={styles.admissionsListTitle}>{labels.steps}</h2>
        </div>
        <ol className="lp-steps">
          {data.steps.map((step, i) => (
            <li key={step.title} className="lp-panel lp-steps__item">
              <span className="lp-steps__num" aria-hidden>
                {i + 1}
              </span>
              <strong>{step.title}</strong>
              <span>{step.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="lp-section lp-split">
        <section className="lp-panel">
          <h3 className="lp-panel__title">{labels.included}</h3>
          <ul className="lp-included__list">
            {data.included.map((item) => (
              <li key={item.title} className="lp-included__item">
                <span className="lp-included__icon" aria-hidden>
                  {item.icon}
                </span>
                <span>
                  <strong>{item.title}</strong>
                  <span>{item.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="lp-panel">
          <h3 className="lp-panel__title">{labels.details}</h3>
          <dl className="lp-details">
            {data.details.map((row) => (
              <div key={row.term} className="lp-details__row">
                <dt>{row.term}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
          {data.note && <p className="lp-details__note">{data.note}</p>}
        </section>
      </div>
    </div>
  );
}
