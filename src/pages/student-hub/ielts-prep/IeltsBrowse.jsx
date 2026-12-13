import React, { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Input, Select } from "antd";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Headphones,
  Languages,
  Mic,
  PenLine,
  Search,
} from "lucide-react";
import { useMyLearningPath } from "../applicant/useMyLearningPath";
import { ApplicantPage } from "../applicant/ApplicantPageShell";
import { Breadcrumb } from "../applicant/Breadcrumb";
import {
  BackButton,
  EmptyState,
  ListRow,
  Panel,
  ProgressBar,
  StatTile,
  StatusPill,
  ViewTabs,
} from "../../../components/student-hub/ui";
import { testPath, route, skills, booksFor, testCount } from "./model.js";
import { testProgress, unfinishedPractices, STATE_LABEL } from "./progress.js";
import { availableLibrary } from "./catalog.js";
import { IELTS_BASE, toTopCoachPath } from "./routes";
import "./browse.scss";

const academicPath = "/ielts/practice/home";
const generalPath = "/ielts/practice/general-training";
const skillMeta = {
  listening: {
    label: "Listening",
    Icon: Headphones,
    description: "4 parts · 40 questions · audio",
  },
  reading: {
    label: "Reading",
    Icon: BookOpen,
    description: "3 passages · 40 questions",
  },
  writing: {
    label: "Writing",
    Icon: PenLine,
    description: "2 tasks · 60 minutes",
  },
  speaking: {
    label: "Speaking",
    Icon: Mic,
    description: "3 parts · record your answers",
  },
};
const years = {
  21: 2026,
  20: 2025,
  19: 2024,
  18: 2023,
  17: 2022,
  16: 2021,
  15: 2020,
  14: 2019,
  13: 2018,
  12: 2017,
  11: 2016,
  10: 2015,
  9: 2013,
  8: 2011,
  7: 2009,
  6: 2007,
  5: 2006,
  4: 2005,
  3: 2002,
  2: 2000,
  1: 1996,
  eg: 2014,
  og: 2014,
};
const STATE_TONE = { "not-started": "neutral", "in-progress": "warning", done: "success" };
const bookLabel = (book) =>
  book === "og"
    ? "Official Guide"
    : book === "eg"
      ? "Exam Essentials"
      : `IELTS ${book}`;
const skillName = (skill) => skillMeta[skill]?.label || skill;
const readableTitle = (r) =>
  `${bookLabel(r.book)}${r.type === "general-training" ? " General Training" : ""} · Test ${r.test} · ${skillName(r.skill)}`;

/**
 * IELTS prep dashboard: the overview and the Academic / General Training
 * catalogs. Renders inside the student workspace (rail + My learning panel)
 * with the shared student UI kit. `Link` takes the practice renderer's
 * internal paths; workspace links use TopCoach paths.
 */
export default function IeltsBrowse({ pagePath, Link, last, progress, catalog }) {
  const myLearningPath = useMyLearningPath();
  const overview = pagePath === "/";
  const type = pagePath === generalPath ? "general-training" : "academic";
  return (
    <div className="ielts-dash">
      <div className="ielts-dash__top">
        <Breadcrumb>
          <RouterLink to={myLearningPath}>My learning</RouterLink>
          <span>/</span>
          {overview ? (
            "IELTS prep"
          ) : (
            <>
              <RouterLink to={IELTS_BASE}>IELTS prep</RouterLink>
              <span>/</span>
              {type === "academic" ? "Academic" : "General Training"}
            </>
          )}
        </Breadcrumb>
        {overview ? (
          <BackButton to={myLearningPath}>Back to My learning</BackButton>
        ) : (
          <BackButton to={IELTS_BASE}>Back to IELTS prep</BackButton>
        )}
      </div>
      {overview ? (
        <Overview Link={Link} last={last} progress={progress} />
      ) : (
        <PracticeLibrary key={type} type={type} Link={Link} progress={progress} catalog={catalog} />
      )}
    </div>
  );
}

function VocabularyLink({ Link }) {
  return (
    <Link to="/ielts/vocabulary" className="tc-btn tc-btn--secondary">
      <Languages size={16} aria-hidden />
      Vocabulary
    </Link>
  );
}

/** "Pick up where you left off": the latest unfinished practices. */
function ContinuePanel({ items }) {
  if (!items.length) return null;
  return (
    <Panel title="Continue practicing" subtitle="Your unfinished tests, most recent first.">
      <div className="ielts-dash__rows">
        {items.map((item) => {
          const Icon = skillMeta[item.skill]?.Icon ?? BookOpen;
          return (
            <ListRow
              key={item.path}
              to={toTopCoachPath(item.path)}
              leading={<Icon size={18} aria-hidden />}
              title={item.label}
              trailing={
                <span className="ielts-dash__go">
                  Continue <ArrowRight size={15} aria-hidden />
                </span>
              }
            />
          );
        })}
      </div>
    </Panel>
  );
}

function Overview({ Link, last, progress }) {
  const unfinished = progress
    ? unfinishedPractices(progress.entries, progress.markers, progress.recent, 3)
    : [];
  const lastRoute = last && last.path ? route(last.path) : null;
  const validLast = !!lastRoute;
  // No stored format setting exists; only a last-opened General Training
  // test sends the Reading tile to the General Training library.
  const readingPath =
    lastRoute?.type === "general-training" ? generalPath : academicPath;
  return (
    <ApplicantPage
      className="ielts-dash__page"
      title="IELTS prep"
      subtitle={validLast ? "Pick up where you left off." : "Choose a skill to start."}
      actions={<VocabularyLink Link={Link} />}
    >
      <Panel
        className="ielts-dash__next"
        title={validLast ? `Continue: ${readableTitle(lastRoute)}` : "Start with a Reading test"}
        actions={
          <Link
            className="tc-btn tc-btn--primary"
            to={validLast ? last.path : `${academicPath}?skill=reading`}
          >
            {validLast ? "Continue" : "Start Reading test"}
            <ArrowRight size={17} aria-hidden />
          </Link>
        }
      />
      <ContinuePanel items={unfinished} />
      <Panel title="Choose a skill">
        <div className="ielts-dash__skills">
          {skills.map((skill) => {
            const { label, Icon, description } = skillMeta[skill];
            return (
              <Link
                key={skill}
                className="ielts-dash__skill"
                to={
                  skill === "reading"
                    ? readingPath === generalPath
                      ? generalPath
                      : `${academicPath}?skill=reading`
                    : `${academicPath}?skill=${skill}`
                }
              >
                <span className="ielts-dash__skill-icon">
                  <Icon size={20} aria-hidden />
                </span>
                <h3>{label}</h3>
                <p>{description}</p>
              </Link>
            );
          })}
        </div>
      </Panel>
    </ApplicantPage>
  );
}

function PracticeLibrary({ type, Link, progress, catalog }) {
  const [query, setQuery] = useState("");
  const [bookFilter, setBookFilter] = useState("all");
  const initialSkill = new URLSearchParams(window.location.search).get("skill");
  const [skill, setSkill] = useState(
    type === "general-training"
      ? "reading"
      : skills.includes(initialSkill)
        ? initialSkill
        : "all",
  );
  const isAcademic = type === "academic";
  // `catalog` is undefined while loading or on error: show the full static list.
  const library = availableLibrary(
    type,
    booksFor(type),
    testCount,
    catalog,
    isAcademic ? skills : ["reading"],
  );
  const books = library.map((g) => g.book);
  const selectedSkills = isAcademic
    ? skill === "all"
      ? skills
      : [skill]
    : ["reading"];
  const groups = library
    .map(({ book, tests: available }) => ({
      book,
      total: available.length,
      tests: available.filter(
        ({ test, skills: have }) =>
          (skill === "all" || !isAcademic || have.includes(skill)) &&
          `${bookLabel(book)} ${isAcademic ? "Academic" : "General Training"} ${years[book]} Test ${test}`
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    }))
    .filter(
      ({ book, tests }) =>
        (bookFilter === "all" || String(book) === bookFilter) && tests.length,
    );
  const count = groups.reduce((n, g) => n + g.tests.length, 0);
  const totalTests = library.reduce((n, g) => n + g.tests.length, 0);

  // Library-wide progress for the stat row (every skill of every test here).
  let done = 0;
  let started = 0;
  if (progress) {
    for (const { book, tests } of library) {
      for (const { test, skills: have } of tests) {
        const summary = testProgress(progress.entries, progress.markers, { type, book: String(book), test }, have);
        for (const s of have) {
          const state = summary.skills[s]?.state;
          if (state === "done") done += 1;
          else if (state === "in-progress") started += 1;
        }
      }
    }
  }
  const unfinished = progress
    ? unfinishedPractices(progress.entries, progress.markers, progress.recent, 3).filter((item) =>
        item.path.includes(`/practice/${type}/`),
      )
    : [];

  const filtered = query || bookFilter !== "all" || (isAcademic && skill !== "all");
  const clear = () => {
    setQuery("");
    setBookFilter("all");
    setSkill(isAcademic ? "all" : "reading");
  };
  const skillQuery = isAcademic && skill !== "all" ? `?skill=${skill}` : "";

  return (
    <ApplicantPage
      className="ielts-dash__page"
      title={isAcademic ? "Academic tests" : "General Training tests"}
      subtitle={
        isAcademic
          ? "Find your next test. Choose a book, then focus on the skill you want to build."
          : "Reading tests only for now."
      }
      actions={<VocabularyLink Link={Link} />}
    >
      <div className="ielts-dash__format">
        <ViewTabs
          ariaLabel="IELTS format"
          value={type}
          items={[
            { key: "academic", label: "Academic", to: toTopCoachPath(academicPath) + skillQuery },
            { key: "general-training", label: "General Training", to: toTopCoachPath(generalPath) },
          ]}
        />
        <span className="ielts-dash__hint">
          {isAcademic ? "Academic is for university study." : "General Training is for work or migration."}
        </span>
      </div>

      {progress && (
        <div className="ielts-dash__stats">
          <StatTile label="Tests in this library" value={totalTests} />
          <StatTile label="Skills completed" value={done} tone="success" />
          <StatTile label="In progress" value={started} tone="brand" />
        </div>
      )}

      <ContinuePanel items={unfinished} />

      <div className="ielts-dash__toolbar">
        <form role="search" className="ielts-dash__search" onSubmit={(e) => e.preventDefault()}>
          <Input
            aria-label="Search tests"
            placeholder="Search books or tests…"
            prefix={<Search size={16} className="tc-search-icon" aria-hidden />}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            allowClear
          />
        </form>
        <Select
          aria-label="Book"
          className="ielts-dash__book"
          value={bookFilter}
          onChange={setBookFilter}
          popupMatchSelectWidth={false}
          options={[
            { value: "all", label: "All books" },
            ...books.map((book) => ({ value: String(book), label: bookLabel(book) })),
          ]}
        />
      </div>
      {isAcademic && (
        <ViewTabs
          ariaLabel="Skill"
          className="ielts-dash__skill-tabs"
          value={skill}
          onChange={setSkill}
          items={[
            { key: "all", label: "All skills" },
            ...skills.map((s) => ({ key: s, label: skillMeta[s].label })),
          ]}
        />
      )}

      <div className="ielts-dash__results">
        <span aria-live="polite">
          {count} {skill !== "all" || !isAcademic ? `${skillMeta[isAcademic ? skill : "reading"].label} ` : ""}
          {count === 1 ? "test" : "tests"}
        </span>
        {filtered && (
          <button type="button" className="tc-btn tc-btn--ghost tc-btn--sm" onClick={clear}>
            Clear filters
          </button>
        )}
      </div>

      {groups.map(({ book, tests, total }) => (
        <Panel
          key={book}
          className="ielts-dash__book-panel"
          title={
            <span className="ielts-dash__book-title">
              <span className="ielts-dash__book-icon">
                <BookOpen size={18} aria-hidden />
              </span>
              <span>
                {bookLabel(book)} <span className="ielts-dash__book-kind">{isAcademic ? "Academic" : "General Training"}</span>
              </span>
            </span>
          }
          subtitle={`${years[book]} · ${total} ${total === 1 ? "test" : "tests"}`}
          actions={book === books[0] ? <StatusPill tone="brand">Newest</StatusPill> : undefined}
        >
          <div className="ielts-dash__tests">
            {tests.map(({ test, skills: have }) => (
              <TestCard
                key={test}
                {...{ type, book, test, Link, progress }}
                availableSkills={have}
                selectedSkills={selectedSkills.filter((s) => have.includes(s))}
              />
            ))}
          </div>
        </Panel>
      ))}
      {!count && (
        <EmptyState
          panel
          level={2}
          icon={Search}
          title="No tests found"
          description="Try a different search or clear your filters."
          actions={
            <button type="button" className="tc-btn tc-btn--primary" onClick={clear}>
              Clear filters
            </button>
          }
        />
      )}
    </ApplicantPage>
  );
}

function TestCard({ type, book, test, Link, progress, selectedSkills, availableSkills }) {
  const summary = progress
    ? testProgress(
        progress.entries,
        progress.markers,
        { type, book: String(book), test },
        availableSkills,
      )
    : null;
  const complete = summary && summary.total > 0 && summary.done === summary.total;
  return (
    <article className={`ielts-dash__test${complete ? " is-complete" : ""}`}>
      <header className="ielts-dash__test-head">
        <div className="ielts-dash__test-title">
          <h3>Test {test}</h3>
          {summary && (
            <span className="ielts-dash__test-count">
              {summary.done} of {summary.total} {summary.total === 1 ? "skill" : "skills"} done
            </span>
          )}
        </div>
        {summary && (
          <ProgressBar
            value={summary.total ? (summary.done / summary.total) * 100 : 0}
            ariaLabel={`Test ${test} progress`}
          />
        )}
      </header>
      <ul className="ielts-dash__test-skills">
        {selectedSkills.map((s) => {
          const { Icon, label } = skillMeta[s];
          const state = summary?.skills[s]?.state ?? "not-started";
          return (
            <li key={s}>
              <Link
                to={testPath({ type, book, test }, s)}
                className={`ielts-dash__test-skill is-${state}`}
                aria-label={`${label}, ${STATE_LABEL[state]}`}
              >
                <span className="ielts-dash__mini-icon">
                  <Icon size={15} aria-hidden />
                </span>
                <span className="ielts-dash__test-skill-label">{label}</span>
                {state === "not-started" ? (
                  <span className="ielts-dash__start">
                    Start <ArrowRight size={14} aria-hidden />
                  </span>
                ) : state === "done" ? (
                  <StatusPill tone="success" icon={<Check size={12} aria-hidden />}>
                    {STATE_LABEL.done}
                  </StatusPill>
                ) : (
                  <StatusPill tone="warning">{STATE_LABEL["in-progress"]}</StatusPill>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <Link to={testPath({ type, book, test }, "score")} className="ielts-dash__review">
        Score &amp; answers <ChevronRight size={14} aria-hidden />
      </Link>
    </article>
  );
}
