import { sm2, type CardState, type Grade } from './sm2';

export const LEECH_FAILURE_THRESHOLD = 8;
export const DEFAULT_DAILY_NEW_CARD_LIMIT = 20;

export type ScheduleResult = {
  ease: number;
  interval_days: number;
  repetitions: number;
  due_at: string;
};

/**
 * Pluggable spaced-repetition scheduler interface so alternative schedulers
 * (e.g., FSRS) can be swapped in without schema rewrites.
 */
export interface SrsScheduler {
  readonly id: string;
  schedule(state: CardState, grade: Grade, nowMs?: number): ScheduleResult;
}

export const sm2Scheduler: SrsScheduler = {
  id: 'sm2',
  schedule(state: CardState, grade: Grade, nowMs = Date.now()): ScheduleResult {
    return sm2(state, grade, nowMs);
  },
};

export function isLeechCard(failedReviewsCount: number): boolean {
  return failedReviewsCount >= LEECH_FAILURE_THRESHOLD;
}

export function getScheduler(_id: 'sm2' = 'sm2'): SrsScheduler {
  return sm2Scheduler;
}
