import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { ITEM_CATEGORIES } from '@traceback/shared';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import {
  GeminiSemanticMatchSchema,
  GeminiVerificationEvalSchema,
  GeminiVerificationQuestionsSchema,
  GeminiVisionOutputSchema,
  type GeminiSemanticMatchOutput,
  type GeminiVerificationEvalOutput,
  type GeminiVerificationQuestionsOutput,
  type GeminiVisionOutput
} from './aiSchemas.js';

export const VISION_PROMPT_VERSION = 'v1.0';
const AI_TIMEOUT_MS = 20000;
const MAX_AI_ATTEMPTS = 2;

export class AiServiceError extends Error {
  public readonly code: 'AI_UNCONFIGURED' | 'AI_TIMEOUT' | 'AI_INVALID_OUTPUT' | 'AI_CALL_FAILED';

  constructor(
    code: 'AI_UNCONFIGURED' | 'AI_TIMEOUT' | 'AI_INVALID_OUTPUT' | 'AI_CALL_FAILED',
    message: string
  ) {
    super(message);
    this.code = code;
  }
}

export interface SemanticCompareInput {
  lostTitle: string;
  lostCategory: string;
  lostDescription: string;
  lostVisualSummary: string | null;
  foundTitle: string;
  foundCategory: string;
  foundDescription: string;
  foundVisualSummary: string | null;
}

export interface VerificationQuestionGenInput {
  itemTitle: string;
  itemCategory: string;
  foundPrivateDetails: string;
  lostPrivateDetails: string;
  foundVisualDistinctive: string[];
}

export interface VerificationEvalInput {
  questions: Array<{
    questionId: string;
    prompt: string;
    expectedAnswerProtected: string;
  }>;
  submittedAnswers: Array<{
    questionId: string;
    answer: string;
  }>;
}

export interface AiProvider {
  readonly modelName: string;
  isConfigured(): boolean;
  analyzeItemImage(imageBuffer: Buffer, mimeType: string): Promise<GeminiVisionOutput>;
  compareItems(input: SemanticCompareInput): Promise<GeminiSemanticMatchOutput>;
  generateVerificationQuestions?(
    input: VerificationQuestionGenInput
  ): Promise<GeminiVerificationQuestionsOutput>;
  evaluateVerificationAnswers?(
    input: VerificationEvalInput
  ): Promise<GeminiVerificationEvalOutput>;
}

const VISION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    objectCategory: {
      type: Type.STRING,
      enum: [...ITEM_CATEGORIES]
    },
    subCategory: { type: Type.STRING },
    primaryColors: { type: Type.ARRAY, items: { type: Type.STRING } },
    secondaryColors: { type: Type.ARRAY, items: { type: Type.STRING } },
    brandOrLogo: { type: Type.STRING, nullable: true },
    visibleMarkings: { type: Type.ARRAY, items: { type: Type.STRING } },
    material: { type: Type.STRING, nullable: true },
    shape: { type: Type.STRING, nullable: true },
    condition: { type: Type.STRING, nullable: true },
    distinctiveFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
    textOnObject: { type: Type.ARRAY, items: { type: Type.STRING } },
    descriptionSummary: { type: Type.STRING },
    confidenceScore: { type: Type.NUMBER },
    uncertaintyNotes: { type: Type.ARRAY, items: { type: Type.STRING } }
  },
  required: [
    'objectCategory',
    'subCategory',
    'primaryColors',
    'descriptionSummary',
    'confidenceScore',
    'uncertaintyNotes'
  ]
};

const MATCH_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    visualSimilarityScore: { type: Type.NUMBER },
    descriptionSimilarityScore: { type: Type.NUMBER },
    supportingObservations: { type: Type.ARRAY, items: { type: Type.STRING } },
    contradictoryObservations: { type: Type.ARRAY, items: { type: Type.STRING } },
    confidenceNote: { type: Type.STRING },
    explanationSummary: { type: Type.STRING }
  },
  required: [
    'visualSimilarityScore',
    'descriptionSimilarityScore',
    'supportingObservations',
    'contradictoryObservations',
    'confidenceNote',
    'explanationSummary'
  ]
};

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new AiServiceError('AI_TIMEOUT', `Gemini request exceeded ${timeoutMs}ms`));
        }, timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class GoogleGeminiProvider implements AiProvider {
  public readonly modelName: string;
  private client: GoogleGenAI | null = null;

  constructor(
    private readonly apiKey = env.GEMINI_API_KEY,
    modelName = env.GEMINI_MODEL
  ) {
    this.modelName = modelName;
  }

  public isConfigured(): boolean {
    return Boolean(this.apiKey && !this.apiKey.startsWith('your_'));
  }

  private getClient(): GoogleGenAI {
    if (!this.isConfigured()) {
      throw new AiServiceError(
        'AI_UNCONFIGURED',
        'GEMINI_API_KEY is not configured on the backend'
      );
    }
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey: this.apiKey });
    }
    return this.client;
  }

  private async executeWithRetry<T>(operationName: string, fn: () => Promise<T>): Promise<T> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAX_AI_ATTEMPTS; attempt++) {
      try {
        return await withTimeout(fn(), AI_TIMEOUT_MS);
      } catch (err) {
        lastError = err;
        logger.warn('Gemini API attempt failed', {
          operationName,
          attempt,
          error: err instanceof Error ? err.message : String(err)
        });
        if (err instanceof AiServiceError && err.code === 'AI_UNCONFIGURED') {
          throw err;
        }
        if (attempt < MAX_AI_ATTEMPTS) {
          await new Promise((r) => setTimeout(r, 400 * attempt));
        }
      }
    }
    if (lastError instanceof AiServiceError) {
      throw lastError;
    }
    throw new AiServiceError(
      'AI_CALL_FAILED',
      lastError instanceof Error ? lastError.message : 'Gemini API call failed'
    );
  }

  public async analyzeItemImage(
    imageBuffer: Buffer,
    mimeType: string
  ): Promise<GeminiVisionOutput> {
    const client = this.getClient();
    const prompt = [
      'You are the TRACEBACK AI Vision Agent inspecting a photograph of a lost or found item.',
      'Extract ONLY attributes clearly visible in the image.',
      'STRICT RULES:',
      '- Never invent brand names, serial numbers, or hidden features that are not clearly visible.',
      '- If lighting, angle, blur, or occlusion makes an attribute uncertain, return null or record it in uncertaintyNotes.',
      '- confidenceScore must be between 0.0 and 1.0 reflecting visual clarity and object identifiability.'
    ].join('\n');

    return this.executeWithRetry('analyzeItemImage', async () => {
      const response = await client.models.generateContent({
        model: this.modelName,
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: imageBuffer.toString('base64')
                }
              }
            ]
          }
        ],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: VISION_RESPONSE_SCHEMA
        }
      });

      const rawText = response.text;
      if (!rawText) {
        throw new AiServiceError('AI_INVALID_OUTPUT', 'Gemini returned empty vision response');
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        throw new AiServiceError('AI_INVALID_OUTPUT', 'Gemini vision response was not valid JSON');
      }

      const validated = GeminiVisionOutputSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw new AiServiceError(
          'AI_INVALID_OUTPUT',
          `Gemini vision output failed schema validation: ${validated.error.issues[0]?.message ?? 'unknown'}`
        );
      }
      return validated.data;
    });
  }

  public async compareItems(input: SemanticCompareInput): Promise<GeminiSemanticMatchOutput> {
    const client = this.getClient();
    const prompt = [
      'You are the TRACEBACK AI Matching Agent comparing a LOST item report and a FOUND item report.',
      'Evaluate ONLY the provided public descriptions and visual summaries.',
      'Rules:',
      '- Score visualSimilarityScore (0-100) and descriptionSimilarityScore (0-100) objectively.',
      '- List specific supportingObservations and contradictoryObservations.',
      '- If details are missing or ambiguous, explicitly note uncertainty in confidenceNote rather than claiming certainty.',
      '',
      `LOST REPORT: Title="${input.lostTitle}", Category="${input.lostCategory}"`,
      `Description: ${input.lostDescription}`,
      `Visual Summary: ${input.lostVisualSummary ?? 'No image analysis available'}`,
      '',
      `FOUND REPORT: Title="${input.foundTitle}", Category="${input.foundCategory}"`,
      `Description: ${input.foundDescription}`,
      `Visual Summary: ${input.foundVisualSummary ?? 'No image analysis available'}`
    ].join('\n');

    return this.executeWithRetry('compareItems', async () => {
      const response = await client.models.generateContent({
        model: this.modelName,
        contents: prompt,
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: MATCH_RESPONSE_SCHEMA
        }
      });

      const rawText = response.text;
      if (!rawText) {
        throw new AiServiceError('AI_INVALID_OUTPUT', 'Gemini returned empty match comparison');
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        throw new AiServiceError('AI_INVALID_OUTPUT', 'Gemini match comparison was not valid JSON');
      }

      const validated = GeminiSemanticMatchSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw new AiServiceError(
          'AI_INVALID_OUTPUT',
          `Gemini match comparison failed schema validation: ${validated.error.issues[0]?.message ?? 'unknown'}`
        );
      }
      return validated.data;
    });
  }

  public async generateVerificationQuestions(
    input: VerificationQuestionGenInput
  ): Promise<GeminiVerificationQuestionsOutput> {
    const client = this.getClient();
    const prompt = [
      'You are the TRACEBACK AI Verification Agent.',
      'Generate 3 specific ownership verification questions that ONLY the true owner can answer.',
      'RULES:',
      '- Never reveal the answer inside the question prompt.',
      '- Base questions primarily on the protected finder/owner evidence and distinctive traits.',
      '- Provide concise expectedAnswerProtected for internal server comparison only.',
      '',
      `Item: ${input.itemTitle} (${input.itemCategory})`,
      `Protected Finder Evidence: ${input.foundPrivateDetails || 'None provided'}`,
      `Protected Owner Evidence: ${input.lostPrivateDetails || 'None provided'}`,
      `Visual Distinctive Traits: ${input.foundVisualDistinctive.join(', ') || 'None'}`
    ].join('\n');

    return this.executeWithRetry('generateVerificationQuestions', async () => {
      const response = await client.models.generateContent({
        model: this.modelName,
        contents: prompt,
        config: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionId: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                    category: { type: Type.STRING },
                    expectedAnswerProtected: { type: Type.STRING }
                  },
                  required: ['questionId', 'prompt', 'category', 'expectedAnswerProtected']
                }
              }
            },
            required: ['questions']
          }
        }
      });

      const rawText = response.text;
      if (!rawText) {
        throw new AiServiceError('AI_INVALID_OUTPUT', 'Empty verification questions response');
      }
      const parsed = GeminiVerificationQuestionsSchema.safeParse(JSON.parse(rawText));
      if (!parsed.success) {
        throw new AiServiceError('AI_INVALID_OUTPUT', 'Verification questions failed validation');
      }
      return parsed.data;
    });
  }

  public async evaluateVerificationAnswers(
    input: VerificationEvalInput
  ): Promise<GeminiVerificationEvalOutput> {
    const client = this.getClient();
    const prompt = [
      'You are the TRACEBACK AI Verification Evaluator.',
      'Compare submitted claimant answers against expectedAnswerProtected.',
      'RULES:',
      '- NEVER copy or reveal expectedAnswerProtected into any feedback field.',
      '- Feedback must be neutral (e.g., "Matches protected record", "Partially matches", "Does not match protected record").',
      '- Use STAFF_REVIEW_REQUIRED whenever answers are ambiguous or partial.',
      '',
      JSON.stringify(input)
    ].join('\n');

    return this.executeWithRetry('evaluateVerificationAnswers', async () => {
      const response = await client.models.generateContent({
        model: this.modelName,
        contents: prompt,
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              evaluationScore: { type: Type.NUMBER },
              recommendation: {
                type: Type.STRING,
                enum: ['PASS_SUGGESTED', 'STAFF_REVIEW_REQUIRED', 'FAIL_SUGGESTED']
              },
              perQuestionFeedback: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionId: { type: Type.STRING },
                    matched: { type: Type.BOOLEAN },
                    feedback: { type: Type.STRING }
                  },
                  required: ['questionId', 'matched', 'feedback']
                }
              }
            },
            required: ['evaluationScore', 'recommendation', 'perQuestionFeedback']
          }
        }
      });

      const rawText = response.text;
      if (!rawText) {
        throw new AiServiceError('AI_INVALID_OUTPUT', 'Empty verification evaluation response');
      }
      const parsed = GeminiVerificationEvalSchema.safeParse(JSON.parse(rawText));
      if (!parsed.success) {
        throw new AiServiceError('AI_INVALID_OUTPUT', 'Verification evaluation failed validation');
      }
      return parsed.data;
    });
  }
}

let activeAiProvider: AiProvider = new GoogleGeminiProvider();

export function getAiProvider(): AiProvider {
  return activeAiProvider;
}

export function setAiProviderForTesting(provider: AiProvider): void {
  activeAiProvider = provider;
}

export function resetAiProvider(): void {
  activeAiProvider = new GoogleGeminiProvider();
}
