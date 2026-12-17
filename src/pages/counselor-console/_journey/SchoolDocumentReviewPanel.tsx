import { useState, type ReactNode } from 'react';
import { Alert, Button, Input, Modal, Radio, message } from 'antd';
import type { StudentDocument } from 'src/app/services/student-hub/types';
import { schoolLabel, usesSchoolAliases } from 'src/lib/schoolDisplay';
import { useReviewSchoolDocumentMutation, type SchoolDocumentReview } from 'src/app/services/schoolDocumentReviewsApi';

type Props = {
  file: StudentDocument;
  reviewHistory: SchoolDocumentReview[];
  userId: string;
  orgId: string;
  studentName: string;
  onClose: () => void;
  reload: () => void;
  download: ReactNode;
};

export function SchoolDocumentReviewPanel({ file, reviewHistory, userId, orgId, studentName, download, onClose, reload }: Props) {
  const [send, { isLoading }] = useReviewSchoolDocumentMutation();
  const [choice, setChoice] = useState<SchoolDocumentReview['status']>();
  const [feedback, setFeedback] = useState('');
  const [failure, setFailure] = useState('');
  const current = reviewHistory.find(r => r.isCurrent);
  const canSend = !!choice && (choice === 'approved' || !!feedback.trim());
  async function submit() {
    if (current || !canSend || !choice || isLoading) return;
    try {
      await send({ orgId, userId, documentId: file.id, expectedUpdatedAt: file.updatedAt,
        decision: choice, feedback: feedback.trim() || undefined }).unwrap();
      message.success('School review shared with ' + studentName);
      onClose();
    } catch (err) {
      if ((err as { status?: number }).status === 409) {
        setFailure('This file or its review has changed. Check the latest version before reviewing it.');
        reload();
      } else setFailure('Could not share the review. Check your access and try again.');
    }
  }
  return <Modal open title="Document review" onCancel={onClose} closable={!isLoading}
    maskClosable={false} keyboard={!isLoading} footer={null} destroyOnClose>
    <div className="cc-document-review">
      <strong>{file.fileName}</strong>
      <div>{download}</div>
      {reviewHistory.map(r => <div className="cc-document-decision" key={r.id}>
        <strong>Version {r.version} · {r.status === 'approved' ? 'Approved' : 'Revision requested'}</strong>
        <span>{usesSchoolAliases(r.studentUserId) ? schoolLabel(r.counselorName) : r.counselorName} · {new Date(r.createdAt).toLocaleDateString()}</span>
        {r.feedback && <p>{r.feedback}</p>}
      </div>)}
      {failure && <Alert type="error" message={failure} />}
      {!current && <>
        <Radio.Group aria-label="Review decision" value={choice} onChange={e => setChoice(e.target.value)}>
          <Radio value="approved">Approve this version</Radio>
          <Radio value="revision_requested">Request revision</Radio>
        </Radio.Group>
        <label htmlFor="cc-doc-feedback">Feedback for {studentName}{choice === 'approved' ? ' (optional)' : ''}</label>
        <Input.TextArea id="cc-doc-feedback" rows={4} maxLength={5000} showCount
          value={feedback} onChange={e => setFeedback(e.target.value)} />
        <span>This decision is shared with the student and applies only to this file version.</span>
      </>}
      <div className="cc-document-actions">
        <Button disabled={isLoading} onClick={onClose}>Close</Button>
        {!current && <Button type="primary" loading={isLoading} disabled={!canSend} onClick={submit}>Share review</Button>}
      </div>
    </div>
  </Modal>;
}
