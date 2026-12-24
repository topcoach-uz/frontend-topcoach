import { Button } from "antd";
import { MessageSquareText, Plus } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import {
  type Counselor,
  useGetStudentLettersQuery,
  type Letter,
} from "src/app/services/recommendationsApi";
import { QueryState } from "../ApplicationQueryState";
import { LetterDetail } from "./LetterDetail";
import { LetterEditor } from "./LetterEditor";
import { LetterDue, LetterStage } from "./LetterStatus";
import { sortLetters } from "./model";
import { useCopy } from "./useCopy";
import "./recommendations.scss";

/** The letter as it was opened, so a background refresh never resets typed text. */
export type LetterEditing = { letter: Letter | null } | null;

/** The letters view of "Your writing". The page owns the heading, the tabs and the main button. */
export function RecommendationsSection({ studentId, counselors, editing, setEditing }: {
  studentId: string;
  counselors: Counselor[];
  editing: LetterEditing;
  setEditing: (editing: LetterEditing) => void;
}) {
  const c = useCopy();
  const query = useGetStudentLettersQuery(studentId, { refetchOnMountOrArgChange: true });
  const [params, setParams] = useSearchParams();

  const letters = sortLetters(query.currentData ?? []);
  const selected = letters.find((row) => row.id === params.get("letter"));
  const select = (id?: string) => {
    const next = new URLSearchParams(params);
    // A ?letter= link has no view of its own: closing the letter must stay on this list.
    next.set("view", "letters");
    if (id) next.set("letter", id);
    else next.delete("letter");
    setParams(next, { replace: !id });
  };
  const reload = () => query.refetch().unwrap();
  const create = () => setEditing({ letter: null });

  return (
    <section className="rec-section sentry-block ph-no-capture ph-block" data-sentry-block=""
      data-clarity-mask="true" aria-label={c("title")}>
      <QueryState loading={query.isLoading} error={query.isError}
        hasData={Boolean(query.currentData)} retry={query.refetch}>
        {!letters.length && (
          <div className="applicant-panel applicant-empty">
            <h2>{c("emptyTitle")}</h2>
            <p>{c("emptyBody")}</p>
            <Button type="primary" icon={<Plus size={16} />} onClick={create}>{c("newRequest")}</Button>
          </div>
        )}
        {letters.length > 0 && (
          <ul className="applicant-panel applicant-card-grid applicant-essay-grid rec-grid">
            {letters.map((letter) => {
              const studied = [letter.subject, letter.grades].filter((value) => value?.trim()).join(" · ");
              return (
                <li className="applicant-writing-card-wrap" key={letter.id}>
                  <button type="button" className="applicant-writing-card" onClick={() => select(letter.id)}>
                    <div className="applicant-writing-card__top">
                      <span className="applicant-writing-card__type">{c("cardType")}</span>
                      <LetterStage status={letter.status} c={c} />
                    </div>
                    <h2>{letter.teacherName || c("noTeacher")}</h2>
                    <p className={`applicant-writing-card__prompt${studied ? "" : " is-empty"}`}>
                      {studied || c("noSubject")}
                    </p>
                    {letter.status === "revision" && letter.feedback?.length > 0 && (
                      <span className="applicant-feedback-badge">
                        <MessageSquareText size={14} aria-hidden /> {c("feedback")}
                      </span>
                    )}
                    <div className="applicant-writing-card__foot"><LetterDue letter={letter} c={c} /></div>
                  </button>
                </li>
              );
            })}
            <li className="applicant-writing-card-wrap rec-grid__new">
              {/* Named by its title and hint, so it differs from the header's "New request". */}
              <button type="button" className="applicant-writing-card applicant-writing-card--new" onClick={create}>
                <span className="applicant-writing-card__plus" aria-hidden><Plus size={20} /></span>
                <strong>{c("newRequest")}</strong>{" "}
                <small>{c("newHint")}</small>
              </button>
            </li>
          </ul>
        )}
      </QueryState>

      {selected && !editing && (
        <LetterDetail key={selected.id} letter={selected} reload={reload} c={c}
          onEdit={() => setEditing({ letter: selected })} onClose={() => select()} />
      )}
      {editing && (
        <LetterEditor key={editing.letter?.id ?? "new"} letter={editing.letter} counselors={counselors}
          reload={reload} c={c} onClose={() => setEditing(null)}
          onSubmitted={(letter) => { setEditing(null); select(letter.id); }} />
      )}
    </section>
  );
}
