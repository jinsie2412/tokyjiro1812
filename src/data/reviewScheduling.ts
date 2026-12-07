import { ReviewLogRow } from '../types';

export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Interval in days indexed by `correct_count`:
 * 0 -> 0 (due now), 1 -> 1 day, 2 -> 3 days, 3 -> 7 days, 4+ -> 14 days
 */
export const REVIEW_INTERVAL_DAYS: readonly number[] = [0, 1, 3, 7, 14] as const;

/**
 * Penalty applied to `correct_count` on `'incorrect'` or `'forgot'`.
 * Kept as a single constant so it can be swapped to a full reset later.
 */
export const REVIEW_INCORRECT_PENALTY = 1;

export const MASTERED_CORRECT_COUNT = 3;

export type ReviewResultType =
  | 'correct'
  | 'incorrect'
  | 'forgot'
  | 'correct_hinted';

export interface SchedulableReviewItem {
  id?: string;
  correct_count?: number;
  last_correct_at?: number | null;
  next_due_at?: number | null;
}

export interface ReviewScheduleOutcome<T extends SchedulableReviewItem> {
  item: T;
  reviewLog: ReviewLogRow;
}

export function getReviewIntervalDays(correctCount: number): number {
  const safeCount = Math.max(0, Math.floor(correctCount));
  if (safeCount >= REVIEW_INTERVAL_DAYS.length) {
    return REVIEW_INTERVAL_DAYS[REVIEW_INTERVAL_DAYS.length - 1];
  }
  return REVIEW_INTERVAL_DAYS[safeCount];
}

export function isItemDue(
  item: Pick<SchedulableReviewItem, 'next_due_at'>,
  now = Date.now()
): boolean {
  return item.next_due_at === null || item.next_due_at === undefined || item.next_due_at <= now;
}

export function isItemMastered(
  item: Pick<SchedulableReviewItem, 'correct_count'>
): boolean {
  return (item.correct_count ?? 0) >= MASTERED_CORRECT_COUNT;
}

export function applyReviewResult<T extends SchedulableReviewItem>(
  item: T,
  result: ReviewResultType,
  now = Date.now(),
  sessionId = 'review',
  note = ''
): ReviewScheduleOutcome<T> {
  const currentCount = Math.max(0, Math.floor(item.correct_count ?? 0));
  const itemId = item.id || '';

  if (result === 'correct_hinted') {
    return {
      item: { ...item },
      reviewLog: {
        id: `rev-${now}-${Math.random().toString(36).slice(2, 7)}`,
        item_id: itemId,
        session_id: sessionId,
        at: now,
        event: 'used_correct_hinted',
        note,
      },
    };
  }

  if (result === 'correct') {
    const nextCount = currentCount + 1;
    const intervalDays = getReviewIntervalDays(nextCount);
    const nextDueAt = now + intervalDays * DAY_MS;
    return {
      item: {
        ...item,
        correct_count: nextCount,
        last_correct_at: now,
        next_due_at: nextDueAt,
      },
      reviewLog: {
        id: `rev-${now}-${Math.random().toString(36).slice(2, 7)}`,
        item_id: itemId,
        session_id: sessionId,
        at: now,
        event: 'used_correct',
        note,
      },
    };
  }

  // 'incorrect' or 'forgot'
  const nextCount = Math.max(0, currentCount - REVIEW_INCORRECT_PENALTY);
  const intervalDays = getReviewIntervalDays(nextCount);
  const nextDueAt = now + intervalDays * DAY_MS;

  return {
    item: {
      ...item,
      correct_count: nextCount,
      next_due_at: nextDueAt,
    },
    reviewLog: {
      id: `rev-${now}-${Math.random().toString(36).slice(2, 7)}`,
      item_id: itemId,
      session_id: sessionId,
      at: now,
      event: 'used_incorrect',
      note,
    },
  };
}
