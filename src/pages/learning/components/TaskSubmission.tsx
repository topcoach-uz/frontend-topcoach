import React, { useEffect, useState } from 'react';
import { Modal, message } from 'antd';
import { ArrowLeft, ArrowRight, Check, RefreshCw, X } from 'lucide-react';
import { StatusPill } from 'src/components/student-hub/ui';
import {
  useGetTasksByLessonQuery,
  useSubmitTaskMutation,
  useGetLessonTaskSubmissionsQuery,
  useRetakeTaskMutation,
} from 'src/app/services/courses';
import type { CourseTaskDto, TaskResultDto } from 'src/app/services/courses';
import { LoaderBlock } from 'src/components/loader';
import './TaskSubmission.scss';

/**
 * Practice-question runner, styled on the student liquid-glass kit.
 *
 * Flow: the student picks an answer per question, walks back and forth
 * via Prev/Next buttons (or ← / → arrow keys), then hits a single
 * "Submit quiz" button. If they try to submit with unanswered
 * questions, a confirmation modal offers "Resume" (jumps to the first
 * unanswered) or "Submit anyway" (scores blanks as wrong). On submit
 * the answers fan out in parallel to the per-task endpoint, then the
 * UI flips to review mode with correct/wrong markers, explanations,
 * and a retry. ≥80% unlocks lesson completion.
 *
 * The backend submit endpoint upserts, so partial-then-full re-submits
 * just bump attemptNumber on the prior rows.
 */

interface TaskSubmissionProps {
  lessonId: string;
  onTaskComplete?: () => void;
  onAllTasksCorrectlyCompleted?: () => void;
  onTasksScoreUpdate?: (correctCount: number, totalCount: number, percentage: number) => void;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const TaskSubmission: React.FC<TaskSubmissionProps> = ({
  lessonId,
  onTaskComplete,
  onAllTasksCorrectlyCompleted,
  onTasksScoreUpdate,
}) => {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [taskResults, setTaskResults] = useState<Record<string, TaskResultDto>>({});
  const [currentTaskIndex, setCurrentTaskIndex] = useState(0);
  const [reviewMode, setReviewMode] = useState(false);
  const [isSubmittingAll, setIsSubmittingAll] = useState(false);
  const [partialConfirmOpen, setPartialConfirmOpen] = useState(false);

  const { data: tasks, isLoading, error } = useGetTasksByLessonQuery(lessonId, {
    skip: !lessonId,
  });
  const { data: existingSubmissions } = useGetLessonTaskSubmissionsQuery(lessonId, {
    skip: !lessonId,
  });
  const [submitTask] = useSubmitTaskMutation();
  const [retakeTask, { isLoading: isRetaking }] = useRetakeTaskMutation();

  // Hydrate from server-side submissions. If every task already has a
  // submission, we land straight in review mode. If only some do (legacy
  // per-question submissions from the old flow), we just pre-fill those
  // answer picks so the user can finish and submit the rest in one shot.
  useEffect(() => {
    if (!existingSubmissions || !tasks) return;

    const picks: Record<string, number> = {};
    const results: Record<string, TaskResultDto> = {};
    existingSubmissions.forEach((sub: any) => {
      const task = tasks.find((t: CourseTaskDto) => t.id === sub.taskId);
      picks[sub.taskId] = sub.submittedAnswerIndex ?? 0;
      results[sub.taskId] = {
        submission: {
          id: sub.id || '',
          taskId: sub.taskId,
          userId: sub.userId || '',
          selectedAnswerIndex: sub.submittedAnswerIndex || 0,
          isCorrect: sub.isCorrect,
          score: sub.isCorrect ? 1 : 0,
          attemptNumber: 1,
          submittedAt: sub.submittedAt || new Date().toISOString(),
        },
        isCorrect: sub.isCorrect,
        score: sub.isCorrect ? 1 : 0,
        correctAnswerIndex: task?.correctAnswerIndex || 0,
        explanation: task?.explanation || '',
      };
    });

    setSelectedAnswers(picks);

    if (existingSubmissions.length > 0 && existingSubmissions.length === tasks.length) {
      setTaskResults(results);
      setReviewMode(true);
    } else {
      setTaskResults({});
      setReviewMode(false);
    }
  }, [existingSubmissions, tasks]);

  // Propagate score upward (unchanged contract).
  useEffect(() => {
    if (!tasks || tasks.length === 0 || !reviewMode) return;
    const correctCount = tasks.filter((task) => {
      const r = taskResults[task.id];
      return !!(r && r.isCorrect);
    }).length;
    const totalCount = tasks.length;
    const percentage = Math.round((correctCount / totalCount) * 100);

    if (onTasksScoreUpdate) onTasksScoreUpdate(correctCount, totalCount, percentage);
    if (percentage >= 80 && onAllTasksCorrectlyCompleted) onAllTasksCorrectlyCompleted();
  }, [taskResults, tasks, reviewMode, onTasksScoreUpdate, onAllTasksCorrectlyCompleted]);

  // ← / → arrow-key navigation. Skip when focus is inside a form field
  // or when a modal is open so we don't steal keys from typing/dialogs.
  useEffect(() => {
    if (!tasks || tasks.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (partialConfirmOpen) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
      if (e.key === 'ArrowLeft') {
        setCurrentTaskIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        setCurrentTaskIndex((i) => Math.min(tasks.length - 1, i + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tasks, partialConfirmOpen]);

  if (isLoading) {
    return (
      <section className="ts-shell">
        <LoaderBlock minHeight={200} />
      </section>
    );
  }

  if (error || !tasks || tasks.length === 0) {
    return null;
  }

  const currentTask = tasks[currentTaskIndex];
  if (!currentTask?.id) return null;

  const result = taskResults[currentTask.id];
  const selectedAnswer = selectedAnswers[currentTask.id];

  const answeredCount = tasks.filter((t) => selectedAnswers[t.id] !== undefined).length;
  const allAnswered = answeredCount === tasks.length;
  const unansweredCount = tasks.length - answeredCount;

  const correctCount = tasks.filter((t) => taskResults[t.id]?.isCorrect).length;
  const incorrectCount = tasks.filter((t) => {
    const r = taskResults[t.id];
    return r && !r.isCorrect;
  }).length;
  const percentage = tasks.length > 0 ? Math.round((correctCount / tasks.length) * 100) : 0;
  const canCompleteLesson = percentage >= 80;

  const onPickAnswer = (taskId: string, idx: number) => {
    if (reviewMode) return;
    setSelectedAnswers((prev) => ({ ...prev, [taskId]: idx }));
  };

  const runSubmit = async () => {
    setIsSubmittingAll(true);
    try {
      // Only submit tasks that actually have a pick. Unanswered ones
      // stay unsubmitted; in review mode they render with the correct
      // answer revealed but no user-answer tag.
      const answered = tasks.filter((t) => selectedAnswers[t.id] !== undefined);
      const responses = await Promise.all(
        answered.map((task) =>
          submitTask({
            taskId: task.id,
            selectedAnswerIndex: selectedAnswers[task.id],
          }).unwrap(),
        ),
      );
      const results: Record<string, TaskResultDto> = {};
      answered.forEach((task, i) => {
        results[task.id] = responses[i];
      });
      setTaskResults(results);
      setReviewMode(true);
      setCurrentTaskIndex(0);
      onTaskComplete?.();
    } catch (err: any) {
      message.error(err?.data?.message || 'Failed to submit quiz.');
    } finally {
      setIsSubmittingAll(false);
    }
  };

  const onSubmitClick = () => {
    if (allAnswered) {
      runSubmit();
      return;
    }
    setPartialConfirmOpen(true);
  };

  const handleResume = () => {
    setPartialConfirmOpen(false);
    const nextIdx = tasks.findIndex((t) => selectedAnswers[t.id] === undefined);
    if (nextIdx >= 0) setCurrentTaskIndex(nextIdx);
  };

  const handleSubmitAnyway = () => {
    setPartialConfirmOpen(false);
    runSubmit();
  };

  const onRetryAll = async () => {
    try {
      await Promise.all(tasks.map((t) => retakeTask(t.id).unwrap()));
      setTaskResults({});
      setSelectedAnswers({});
      setReviewMode(false);
      setCurrentTaskIndex(0);
      message.success('Questions reset.');
    } catch (err: any) {
      message.error(err?.data?.message || 'Failed to reset questions.');
    }
  };

  const goPrev = () => setCurrentTaskIndex((i) => Math.max(0, i - 1));
  const goNext = () =>
    setCurrentTaskIndex((i) => Math.min(tasks.length - 1, i + 1));

  const isLast = currentTaskIndex === tasks.length - 1;
  const picked = selectedAnswer !== undefined;
  const showSubmit = !reviewMode && (allAnswered || isLast);

  return (
    <section className="ts-shell" aria-label="Practice questions">
      <header className="ts-top">
        <span className="ts-top__eyebrow">{reviewMode ? 'Practice · Review' : 'Practice'}</span>
        {reviewMode ? (
          <StatusPill tone={canCompleteLesson ? 'success' : 'warning'}>
            {correctCount}/{tasks.length} correct · {percentage}%
          </StatusPill>
        ) : (
          <span className="ts-top__count">
            <strong>{currentTaskIndex + 1}</strong> / {tasks.length}
          </span>
        )}
      </header>

      {/* Segmented progress: one segment per question; click to jump. */}
      <ol className="ts-progress" aria-label="Questions">
        {tasks.map((task, i) => {
          const r = taskResults[task.id];
          const state = reviewMode && r
            ? r.isCorrect ? 'correct' : 'wrong'
            : selectedAnswers[task.id] !== undefined ? 'answered' : 'empty';
          const current = i === currentTaskIndex;
          return (
            <li key={task.id}>
              <button
                type="button"
                className={`ts-seg ts-seg--${state}${current ? ' is-current' : ''}`}
                onClick={() => setCurrentTaskIndex(i)}
                aria-current={current ? 'step' : undefined}
                aria-label={`Question ${i + 1}${state === 'answered' ? ', answered' : state === 'correct' ? ', correct' : state === 'wrong' ? ', incorrect' : ''}`}
              />
            </li>
          );
        })}
      </ol>

      <article className="ts-card" key={currentTask.id}>
        <h3 className="ts-card__question" id={`ts-q-${currentTask.id}`}>{currentTask.question}</h3>

        <div className="ts-tiles" role="radiogroup" aria-labelledby={`ts-q-${currentTask.id}`}>
          {currentTask.options.map((option, idx) => {
            const isSelected = selectedAnswer === idx;
            const isCorrect = idx === currentTask.correctAnswerIndex;
            const isUserAnswer = result?.submission.selectedAnswerIndex === idx;
            const showReveal = reviewMode && !!result;

            let stateClass = '';
            if (showReveal) {
              if (isCorrect) stateClass = 'ts-tile--correct';
              else if (isUserAnswer) stateClass = 'ts-tile--wrong';
              else stateClass = 'ts-tile--dim';
            } else if (isSelected) {
              stateClass = 'ts-tile--picked';
            }
            const mark = showReveal
              ? isCorrect ? <Check size={14} strokeWidth={3} /> : isUserAnswer ? <X size={14} strokeWidth={3} /> : null
              : isSelected ? <Check size={14} strokeWidth={3} /> : null;

            return (
              <button
                key={idx}
                type="button"
                role="radio"
                aria-checked={showReveal ? isUserAnswer : isSelected}
                className={`ts-tile ${stateClass}`}
                onClick={() => onPickAnswer(currentTask.id, idx)}
                disabled={reviewMode}
              >
                <span className="ts-tile__head">
                  <span className="ts-tile__letter" aria-hidden>{LETTERS[idx] ?? '?'}</span>
                  {mark && <span className="ts-tile__mark" aria-hidden>{mark}</span>}
                </span>
                <span className="ts-tile__text">{option.text}</span>
                {showReveal && isCorrect && <span className="ts-tile__note">Correct answer</span>}
                {showReveal && isUserAnswer && !isCorrect && <span className="ts-tile__note">Your answer</span>}
              </button>
            );
          })}
        </div>

        {reviewMode && result?.explanation && (
          <aside className="ts-explanation">
            <span className="ts-explanation__label">Why</span>
            <p>{result.explanation}</p>
          </aside>
        )}
      </article>

      {reviewMode && (
        <div className={`ts-result${canCompleteLesson ? ' is-pass' : ''}`}>
          <div className="ts-result__score">
            <strong>{percentage}%</strong>
            <span>{correctCount} of {tasks.length} correct</span>
          </div>
          <p className="ts-result__text">
            {canCompleteLesson
              ? 'Passed! This lesson is complete and the next one is unlocked.'
              : 'You need 80% to complete this lesson and unlock the next one. Review the answers, then try again.'}
          </p>
          <button
            type="button"
            className="tc-btn tc-btn--secondary tc-btn--sm"
            onClick={onRetryAll}
            disabled={isRetaking}
          >
            <RefreshCw size={15} aria-hidden /> {isRetaking ? 'Resetting…' : 'Retry questions'}
          </button>
        </div>
      )}

      <nav className="ts-nav" aria-label="Question navigation">
        <button
          type="button"
          className="tc-btn tc-btn--ghost tc-btn--sm"
          onClick={goPrev}
          disabled={currentTaskIndex === 0}
        >
          <ArrowLeft size={16} aria-hidden /> Back
        </button>
        <div className="ts-nav__right">
          {!isLast && (
            <button
              type="button"
              className={`tc-btn tc-btn--sm ${reviewMode || showSubmit ? 'tc-btn--secondary' : picked ? 'tc-btn--primary' : 'tc-btn--ghost'}`}
              onClick={goNext}
            >
              {reviewMode ? 'Next' : picked ? 'Next question' : 'Skip'} <ArrowRight size={16} aria-hidden />
            </button>
          )}
          {showSubmit && (
            <button
              type="button"
              className="tc-btn tc-btn--primary tc-btn--sm"
              onClick={onSubmitClick}
              disabled={isSubmittingAll}
            >
              {isSubmittingAll ? 'Submitting…' : 'Submit quiz'}
            </button>
          )}
        </div>
      </nav>

      <Modal
        open={partialConfirmOpen}
        onCancel={handleResume}
        onOk={handleSubmitAnyway}
        title="Submit quiz?"
        okText="Submit anyway"
        cancelText="Resume"
        okButtonProps={{ danger: true }}
        destroyOnClose
      >
        <p>
          You haven't answered all questions. You still have{' '}
          <strong>
            {unansweredCount} {unansweredCount === 1 ? 'question' : 'questions'}
          </strong>{' '}
          left.
        </p>
        <p style={{ marginTop: 8, opacity: 0.75 }}>
          <em>Resume</em> jumps to your first unanswered question.{' '}
          <em>Submit anyway</em> scores blanks as incorrect.
        </p>
      </Modal>
    </section>
  );
};

export default TaskSubmission;
