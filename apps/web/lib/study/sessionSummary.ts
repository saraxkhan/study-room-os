import type { Grade } from '@/lib/srs/sm2';

export type ReviewRecord = {
  cardId: string;
  grade: Grade;
};

export function computeStudySummary(reviews: ReviewRecord[]): {
  total: number;
  goodPlusCount: number;
  goodPlusPercent: number;
} {
  const total = reviews.length;
  if (total === 0) {
    return { total: 0, goodPlusCount: 0, goodPlusPercent: 0 };
  }
  const goodPlusCount = reviews.filter((r) => r.grade >= 3).length;
  const goodPlusPercent = Math.round((goodPlusCount / total) * 100);
  return { total, goodPlusCount, goodPlusPercent };
}
