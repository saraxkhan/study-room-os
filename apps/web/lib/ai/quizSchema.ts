import { z } from 'zod';

export const QuizQuestionSchema = z.object({
  id: z.string(),
  kind: z.enum(['mcq', 'short']),
  prompt: z.string().min(4),
  options: z.array(z.string()).max(6).default([]),
  correctAnswer: z.string().min(1),
  explanation: z.string().default(''),
});

export const QuizSchema = z.object({
  title: z.string().min(2).max(120),
  questions: z.array(QuizQuestionSchema).min(1).max(10),
});

export type QuizPayload = z.infer<typeof QuizSchema>;
