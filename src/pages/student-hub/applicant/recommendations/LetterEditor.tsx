import { useState } from "react";
import { Alert, Button, Input, Modal } from "antd";
import type { Counselor, Letter } from "src/app/services/recommendationsApi";
import { AnswerField } from "./AnswerField";
import { Field } from "./Field";
import { feedbackFor, generalFeedback, STEP_ANSWERS, stepHasProblem, STEPS, type AnswerKey } from "./model";
import { TeacherStep } from "./TeacherStep";
import type { Translate } from "./useCopy";
import { useLetterEditor } from "./useLetterEditor";

const isRequired = (key: AnswerKey): key is "whyTeacher" | "proudWork" | "goals" =>
  key === "whyTeacher" || key === "proudWork" || key === "goals";

export function LetterEditor({ letter, counselors, reload, onClose, onSubmitted, c }: {
  letter: Letter | null;
  counselors: Counselor[];
  reload: () => Promise<Letter[]>;
  onClose: () => void;
  onSubmitted: (letter: Letter) => void;
  c: Translate;
}) {
  const editor = useLetterEditor({ letter, counselors, reload, onSubmitted, c });
  const { form, change, saved, step, setStep, problems, dirty, phase, error, conflict, latestEditable } = editor;
  const [leaving, setLeaving] = useState(false);
  const locked = phase === "submit";
  const revision = saved?.status === "revision";
  const index = STEPS.indexOf(step);
  const general = generalFeedback(saved?.feedback);
  const requestClose = () => {
    if (phase) return;
    if (dirty) setLeaving(true);
    else onClose();
  };

  return <>
    {/* Portaled outside the section, so it needs its own session replay opt-outs. */}
    <Modal open rootClassName="applicant-modal rec-modal sentry-block ph-no-capture ph-block" data-sentry-block=""
      data-clarity-mask="true" width={760} title={c(letter ? "editorEdit" : "editorNew")}
      onCancel={requestClose} maskClosable={false} closable={!phase} footer={null}>
      <div className="rec-progress">
        {/* Narrow screens only: the buttons shrink to numbers, so this names the current step.
            Screen readers get the same from the buttons, which keep their names. */}
        <div className="rec-progress__current" aria-hidden>
          <strong>{c(`step_${step}`)}</strong>
          <span>{c("stepOf", { current: String(index + 1), total: String(STEPS.length) })}</span>
        </div>
        <nav className="rec-steps" aria-label={c("steps")}>
          {STEPS.map((item, position) => (
            <button key={item} type="button" className={item === step ? "is-active" : ""}
              aria-current={item === step ? "step" : undefined} onClick={() => setStep(item)}>
              <span className="rec-steps__number" aria-hidden>{position + 1}</span>
              <span className="rec-steps__label">{c(`step_${item}`)}</span>
              {stepHasProblem(item, problems) && <em role="img" aria-label={c("needsAttention")}>!</em>}
            </button>
          ))}
        </nav>
      </div>

      {conflict && (
        <Alert type="warning" showIcon role="alert" message={c("conflictTitle")}
          description={<>
            <p>{c(latestEditable ? "conflictBody" : "conflictClosed")}</p>
            {latestEditable && <div className="applicant-actions">
              <Button size="small" onClick={editor.loadLatest}>{c("loadLatest")}</Button>
              <Button size="small" onClick={editor.keepMine}>{c("keepMine")}</Button>
            </div>}
          </>} />
      )}
      {error && !conflict && <Alert type="error" showIcon role="alert" message={c(error)} />}
      {general.map((item, position) => (
        <div key={position} className="rec-feedback">
          <strong>{c("feedback")}</strong>
          {item.comment && <p>{item.comment}</p>}
          {item.suggestion && <blockquote>{item.suggestion}</blockquote>}
        </div>
      ))}

      {/* Every step stays mounted so typed text and undo survive switching. */}
      {STEPS.map((item) => (
        <section key={item} className="rec-step" hidden={item !== step} aria-label={c(`step_${item}`)}>
          {item === "teacher" && (
            <TeacherStep form={form} saved={saved} counselors={counselors} problems={problems}
              disabled={locked} onChange={change} c={c} />
          )}
          {item === "academic" && (["subject", "grades"] as const).map((name) => (
            <Field key={name} id={`rec-${name}`} label={c(`f_${name}`)} required problem={problems[name]}
              hint={name === "grades" ? c("h_grades") : undefined} c={c}>
              {(control) => (
                <Input {...control} value={form[name]} disabled={locked} maxLength={200}
                  status={problems[name] ? "error" : undefined}
                  onChange={(event) => change(name === "subject"
                    ? { subject: event.target.value } : { grades: event.target.value })} />
              )}
            </Field>
          ))}
          {STEP_ANSWERS[item].map((key) => (
            <AnswerField key={key} name={key} value={form.answers[key] ?? ""} disabled={locked} c={c}
              feedback={feedbackFor(saved?.feedback, key)}
              required={isRequired(key)} problem={isRequired(key) ? problems[key] : undefined}
              onChange={(value) => change({ answers: { ...form.answers, [key]: value } })} />
          ))}
        </section>
      ))}

      <footer className="rec-editor__foot">
        <span role="status">{dirty ? c("unsaved") : saved ? c("allSaved") : ""}</span>
        <div className="applicant-actions">
          {index > 0 && <Button disabled={locked} onClick={() => setStep(STEPS[index - 1])}>{c("back")}</Button>}
          <Button loading={phase === "save"} disabled={locked || Boolean(conflict) || (Boolean(saved) && !dirty)}
            onClick={editor.save}>{c(revision ? "saveChanges" : "saveDraft")}</Button>
          {index < STEPS.length - 1 ? (
            <Button type="primary" disabled={locked} onClick={() => setStep(STEPS[index + 1])}>{c("next")}</Button>
          ) : (
            <Button type="primary" loading={locked} disabled={phase === "save" || Boolean(conflict)}
              onClick={editor.submit}>{c(revision ? "resubmit" : "submit")}</Button>
          )}
        </div>
      </footer>
    </Modal>
    <Modal open={leaving} rootClassName="applicant-modal" title={c("leaveTitle")} okText={c("leave")}
      cancelText={c("stay")} okButtonProps={{ danger: true }} onOk={onClose} onCancel={() => setLeaving(false)}>
      <p>{c("leaveBody")}</p>
    </Modal>
  </>;
}
