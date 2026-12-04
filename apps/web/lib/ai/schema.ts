import { z } from 'zod';

export const ReportSchema = z.object({
  summary: z.string().min(1).max(2000),
  key_concepts: z
    .array(
      z.object({
        name: z.string(),
        definition: z.string(),
        related: z.array(z.string()).default([]),
      }),
    )
    .max(25),
  action_items: z.array(z.object({ text: z.string() })).max(15),
  flashcards: z
    .array(
      z.object({
        topic: z.string().optional(),
        front: z.string().min(3),
        back: z.string().min(1),
      }),
    )
    .max(30),
});

export type ReportResult = z.infer<typeof ReportSchema>;
