import { logger } from '../../config/logger.js';
import type { IAIAnalysis } from '../../models/AIAnalysis.js';
import type { IFoundItem } from '../../models/FoundItem.js';
import type { ILostItem } from '../../models/LostItem.js';
import type { IVerificationQuestion } from '../../models/VerificationSession.js';
import { getAiProvider } from '../ai/geminiClient.js';
import { tokenizeText } from '../matching/hybridMatcher.js';

export interface GeneratedVerificationPlan {
  questions: IVerificationQuestion[];
  questionSource: 'gemini' | 'deterministic_evidence';
}

export interface EvaluatedAnswersOutcome {
  evaluationScore: number;
  recommendation: 'PASS_SUGGESTED' | 'STAFF_REVIEW_REQUIRED' | 'FAIL_SUGGESTED';
  perQuestionFeedback: Array<{
    questionId: string;
    matched: boolean;
    feedback: string;
  }>;
}

function buildDeterministicQuestions(
  lostItem: ILostItem,
  foundItem: IFoundItem,
  foundAnalysis: IAIAnalysis | null
): IVerificationQuestion[] {
  const questions: IVerificationQuestion[] = [];
  const protectedFound = foundItem.privateIdentifyingDetails?.trim() ?? '';
  const protectedLost = lostItem.privateIdentifyingDetails?.trim() ?? '';

  if (protectedFound) {
    questions.push({
      questionId: 'q_private_markings',
      prompt:
        'Describe any hidden internal markings, stickers, engravings, or serial digits inside or on the underside of the item that are not visible in public photos.',
      category: 'private_evidence',
      expectedAnswerProtected: protectedFound,
      weight: 2
    });
  } else if (protectedLost) {
    questions.push({
      questionId: 'q_owner_record',
      prompt:
        'Provide the unique private identifying detail or serial/engraving clue you recorded for this item.',
      category: 'private_evidence',
      expectedAnswerProtected: protectedLost,
      weight: 2
    });
  }

  const distinctive = foundAnalysis?.extractedAttributes?.distinctiveFeatures ?? [];
  const textOnObject = foundAnalysis?.extractedAttributes?.textOnObject ?? [];
  if (distinctive.length > 0 || textOnObject.length > 0) {
    questions.push({
      questionId: 'q_distinctive_detail',
      prompt:
        'Name a distinctive wear mark, sticker, text label, or accessory detail specific to your item.',
      category: 'visual_trait',
      expectedAnswerProtected: [...distinctive, ...textOnObject].join(' '),
      weight: 1
    });
  }

  questions.push({
    questionId: 'q_loss_context',
    prompt:
      'Describe the exact spot or surrounding context where you believe the item was left, plus any contents or accessories.',
    category: 'contextual',
    expectedAnswerProtected: `${foundItem.locationLabel} ${foundItem.description}`,
    weight: 1
  });

  return questions;
}

function scoreDeterministicAnswers(
  questions: IVerificationQuestion[],
  submitted: Array<{ questionId: string; answer: string }>
): EvaluatedAnswersOutcome {
  const answerMap = new Map(submitted.map((a) => [a.questionId, a.answer]));
  let totalWeight = 0;
  let weightedScore = 0;
  const feedback: EvaluatedAnswersOutcome['perQuestionFeedback'] = [];

  for (const q of questions) {
    const userAnswer = answerMap.get(q.questionId) ?? '';
    const expectedTokens = tokenizeText(q.expectedAnswerProtected);
    const actualTokens = tokenizeText(userAnswer);

    let overlap = 0;
    for (const token of actualTokens) {
      if (expectedTokens.has(token)) overlap++;
    }

    const ratio =
      expectedTokens.size === 0
        ? 0.5
        : Math.min(1, overlap / Math.min(expectedTokens.size, 3));
    const matched = ratio >= 0.45;
    totalWeight += q.weight;
    weightedScore += ratio * 100 * q.weight;

    feedback.push({
      questionId: q.questionId,
      matched,
      feedback: matched
        ? 'Aligns with protected evidence record'
        : ratio > 0.2
          ? 'Partially aligned; flagged for human reviewer inspection'
          : 'Does not match protected evidence record'
    });
  }

  const evaluationScore = totalWeight > 0 ? Math.round(weightedScore / totalWeight) : 0;
  // Deterministic verification always recommends STAFF_REVIEW_REQUIRED if score is mid-range
  const recommendation: EvaluatedAnswersOutcome['recommendation'] =
    evaluationScore >= 75
      ? 'PASS_SUGGESTED'
      : evaluationScore >= 40
        ? 'STAFF_REVIEW_REQUIRED'
        : 'FAIL_SUGGESTED';

  return { evaluationScore, recommendation, perQuestionFeedback: feedback };
}

/**
 * VerificationAgent: Generates item-specific private ownership questions and evaluates
 * submitted answers against protected evidence without leaking expected answers.
 */
export const VerificationAgent = {
  async generateQuestions(
    lostItem: ILostItem,
    foundItem: IFoundItem,
    foundAnalysis: IAIAnalysis | null
  ): Promise<GeneratedVerificationPlan> {
    const provider = getAiProvider();
    if (provider.isConfigured() && provider.generateVerificationQuestions) {
      try {
        const res = await provider.generateVerificationQuestions({
          itemTitle: foundItem.title,
          itemCategory: foundItem.category,
          foundPrivateDetails: foundItem.privateIdentifyingDetails ?? '',
          lostPrivateDetails: lostItem.privateIdentifyingDetails ?? '',
          foundVisualDistinctive:
            foundAnalysis?.extractedAttributes?.distinctiveFeatures ?? []
        });
        return {
          questions: res.questions.map((q, idx) => ({
            ...q,
            weight: idx === 0 ? 2 : 1
          })),
          questionSource: 'gemini'
        };
      } catch (err) {
        logger.warn('Gemini verification question generation failed; using evidence fallback', {
          error: err instanceof Error ? err.message : String(err)
        });
      }
    }

    return {
      questions: buildDeterministicQuestions(lostItem, foundItem, foundAnalysis),
      questionSource: 'deterministic_evidence'
    };
  },

  async evaluateAnswers(
    questions: IVerificationQuestion[],
    submittedAnswers: Array<{ questionId: string; answer: string }>
  ): Promise<EvaluatedAnswersOutcome> {
    const provider = getAiProvider();
    if (provider.isConfigured() && provider.evaluateVerificationAnswers) {
      try {
        const res = await provider.evaluateVerificationAnswers({
          questions: questions.map((q) => ({
            questionId: q.questionId,
            prompt: q.prompt,
            expectedAnswerProtected: q.expectedAnswerProtected
          })),
          submittedAnswers
        });
        return res;
      } catch (err) {
        logger.warn('Gemini verification evaluation failed; using deterministic scoring', {
          error: err instanceof Error ? err.message : String(err)
        });
      }
    }

    return scoreDeterministicAnswers(questions, submittedAnswers);
  }
};
