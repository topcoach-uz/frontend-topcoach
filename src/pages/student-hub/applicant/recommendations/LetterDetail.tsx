import { useState } from "react";
import { Alert, Button, Modal, Popconfirm, message } from "antd";
import { useStudentLetterActionMutation, type Letter } from "src/app/services/recommendationsApi";
import { displayApplicantDate } from "../applicantDate";
import { LetterDue, LetterStage, LetterTimeline } from "./LetterStatus";
import { ANSWER_KEYS, isCancellable, isConflict, isEditable, type AnswerKey } from "./model";
import type { CopyKey } from "./copy.en";
import type { Translate } from "./useCopy";

export function LetterDetail({ letter, reload, onEdit, onClose, c }: {
  letter: Letter;
  reload: () => Promise<Letter[]>;
  onEdit: () => void;
  onClose: () => void;
  c: Translate;
}) {
  const [act, { isLoading }] = useStudentLetterActionMutation();
  const [error, setError] = useState<CopyKey | null>(null);
  const run = async (action: "withdraw" | "cancel") => {
    if (isLoading) return;
    setError(null);
    try {
      await act({ id: letter.id, version: letter.version, action }).unwrap();
      message.success(c(action === "withdraw" ? "withdrawn" : "cancelled"));
    } catch (cause) {
      if (isConflict(cause)) {
        setError("actionConflict");
        await reload().catch(() => undefined);
      } else setError("actionError");
    }
  };

  const facts = ([
    ["f_counselor", letter.counselorName],
    ["f_teacherEmail", letter.teacherEmail],
    ["f_subject", letter.subject],
    ["f_grades", letter.grades],
    ["f_note", letter.note],
    ...ANSWER_KEYS.map((key): [CopyKey, string] => [`f_${key}`, letter.answers?.[key] ?? ""]),
  ] as [CopyKey, string][]).filter(([, value]) => value?.trim());

  return (
    // Portaled outside the section, so it needs its own session replay opt-outs.
    <Modal open rootClassName="applicant-modal rec-modal sentry-block ph-no-capture ph-block" data-sentry-block=""
      data-clarity-mask="true" width={760} onCancel={onClose} footer={null}
      title={letter.teacherName || c("noTeacher")}>
      <div className="rec-detail__meta">
        <LetterStage status={letter.status} c={c} />
        <LetterDue letter={letter} c={c} />
      </div>
      {letter.status !== "cancelled" && <LetterTimeline status={letter.status} c={c} />}
      <p>{c(`hint_${letter.status}`, {
        counselor: letter.counselorName,
        date: displayApplicantDate(letter.submittedAt),
      })}</p>
      {(letter.status === "with_teacher" || letter.status === "submitted") && (
        <p className="rec-field__hint">{c("confidential")}</p>
      )}
      {error && <Alert type={error === "actionConflict" ? "warning" : "error"} showIcon role="alert" message={c(error)} />}

      {letter.feedback?.length > 0 && (
        <section className="rec-detail__section">
          <h3>{c("feedback")}</h3>
          {letter.feedback.map((item, index) => (
            <div key={index} className="rec-feedback">
              {ANSWER_KEYS.includes(item.field as AnswerKey) && <strong>{c(`f_${item.field as AnswerKey}`)}</strong>}
              {item.comment && <p>{item.comment}</p>}
              {item.suggestion && <><small>{c("suggestion")}</small><blockquote>{item.suggestion}</blockquote></>}
            </div>
          ))}
        </section>
      )}

      <details className="rec-detail__section">
        <summary>{c("yourRequest")}</summary>
        <dl>{facts.map(([key, value]) => <div key={key}><dt>{c(key)}</dt><dd>{value}</dd></div>)}</dl>
      </details>

      <div className="applicant-actions applicant-actions--end">
        {isCancellable(letter.status) && (
          <Popconfirm title={c("cancelTitle")} description={c("cancelBody")} okText={c("cancelRequest")}
            cancelText={c("keepRequest")} okButtonProps={{ danger: true }} onConfirm={() => run("cancel")}>
            <Button danger type="text" disabled={isLoading}>{c("cancelRequest")}</Button>
          </Popconfirm>
        )}
        {letter.status === "in_review" && (
          <Popconfirm title={c("withdrawTitle")} description={c("withdrawBody")} okText={c("withdraw")}
            cancelText={c("keepRequest")} onConfirm={() => run("withdraw")}>
            <Button disabled={isLoading}>{c("withdraw")}</Button>
          </Popconfirm>
        )}
        {isEditable(letter.status) ? (
          <Button type="primary" disabled={isLoading} onClick={onEdit}>
            {c(letter.status === "revision" ? "revise" : "continueEditing")}
          </Button>
        ) : <Button onClick={onClose}>{c("close")}</Button>}
      </div>
    </Modal>
  );
}
