import { z } from 'zod';
import { ITEM_CATEGORIES } from '@traceback/shared';

export const GeminiVisionOutputSchema = z.object({
  objectCategory: z.enum(ITEM_CATEGORIES),
  subCategory: z.string().trim().min(1).max(80),
  primaryColors: z.array(z.string().trim().min(1).max(40)).max(5),
  secondaryColors: z.array(z.string().trim().min(1).max(40)).max(5).default([]),
  brandOrLogo: z.string().trim().max(80).nullable().default(null),
  visibleMarkings: z.array(z.string().trim().min(1).max(120)).max(8).default([]),
  material: z.string().trim().max(60).nullable().default(null),
  shape: z.string().trim().max(60).nullable().default(null),
  condition: z.string().trim().max(80).nullable().default(null),
  distinctiveFeatures: z.array(z.string().trim().min(1).max(140)).max(10).default([]),
  textOnObject: z.array(z.string().trim().min(1).max(100)).max(8).default([]),
  descriptionSummary: z.string().trim().min(5).max(500),
  confidenceScore: z.number().min(0).max(1),
  uncertaintyNotes: z.array(z.string().trim().min(1).max(180)).max(6).default([])
});

export type GeminiVisionOutput = z.infer<typeof GeminiVisionOutputSchema>;

export const GeminiSemanticMatchSchema = z.object({
  visualSimilarityScore: z.number().min(0).max(100),
  descriptionSimilarityScore: z.number().min(0).max(100),
  supportingObservations: z.array(z.string().trim().min(1).max(200)).max(8),
  contradictoryObservations: z.array(z.string().trim().min(1).max(200)).max(8),
  confidenceNote: z.string().trim().min(3).max(250),
  explanationSummary: z.string().trim().min(10).max(600)
});

export type GeminiSemanticMatchOutput = z.infer<typeof GeminiSemanticMatchSchema>;

export const GeminiVerificationQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        questionId: z.string().trim().min(1).max(40),
        prompt: z.string().trim().min(8).max(300),
        category: z.string().trim().min(2).max(60),
        expectedAnswerProtected: z.string().trim().min(1).max(300)
      })
    )
    .min(2)
    .max(5)
});

export type GeminiVerificationQuestionsOutput = z.infer<typeof GeminiVerificationQuestionsSchema>;

export const GeminiVerificationEvalSchema = z.object({
  evaluationScore: z.number().min(0).max(100),
  recommendation: z.enum(['PASS_SUGGESTED', 'STAFF_REVIEW_REQUIRED', 'FAIL_SUGGESTED']),
  perQuestionFeedback: z
    .array(
      z.object({
        questionId: z.string().trim().min(1),
        matched: z.boolean(),
        feedback: z.string().trim().min(3).max(200)
      })
    )
    .min(1)
});

export type GeminiVerificationEvalOutput = z.infer<typeof GeminiVerificationEvalSchema>;
